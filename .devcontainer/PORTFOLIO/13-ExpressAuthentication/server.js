require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const passport = require("passport");
const passportLocalMongoose = require("passport-local-mongoose");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const findOrCreate = require("mongoose-findorcreate");
const cookieParser = require("cookie-parser");
const path = require("path");

const app = express();

// Middleware de parsing y archivos estáticos
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// Motor de plantillas EJS
app.set("views", path.join(__dirname, "views"));
app.engine("ejs", require("ejs").renderFile);
app.set("view engine", "ejs");

// 1. Configuración de cookie-parser con clave secreta opcional
const cookieSecret = process.env.COOKIE_SECRET || process.env.SECRET || "MiddleEarthCookieSecretKey";
app.use(cookieParser(cookieSecret));

// 2. Configuración de express-session
const sessionSecret = process.env.SECRET || "MiddleEarthSessionSecretKey";
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 24, // 1 día
      httpOnly: true,
    },
  })
);

// 3. Inicialización de Passport y gestión de sesiones
app.use(passport.initialize());
app.use(passport.session());

// Conexión a MongoDB
const mongoUrl = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/LOTR";
mongoose
  .connect(mongoUrl)
  .then(() => console.log("Conectado exitosamente a MongoDB en:", mongoUrl))
  .catch((err) => console.error("Error al conectar a MongoDB:", err.message));

// Definición del esquema de usuario
const userSchema = new mongoose.Schema({
  username: { type: String, unique: false },
  email: String,
  googleId: String,
  secret: String, // Requisito Extra: secreto guardado en la BD
});
userSchema.set("strictQuery", true);

// Integración de plugins para autenticación local y findOrCreate
userSchema.plugin(passportLocalMongoose, {
  usernameField: "username",
});
userSchema.plugin(findOrCreate);

const User = mongoose.model("User", userSchema);

// Estrategia Local
passport.use(User.createStrategy());

// Serialización y Deserialización universal (soporta Local y Google OAuth)
passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});

// Estrategia Google OAuth 2.0
const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const isGoogleConfigured =
  googleClientId &&
  googleClientSecret &&
  googleClientId !== "your_google_client_id_here" &&
  googleClientSecret !== "your_google_client_secret_here";

if (isGoogleConfigured) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: googleClientId,
        clientSecret: googleClientSecret,
        callbackURL:
          process.env.GOOGLE_CALLBACK_URL ||
          "http://localhost:3000/auth/google/secrets",
        userProfileURL: "https://www.googleapis.com/oauth2/v3/userinfo",
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          let user = await User.findOne({ googleId: profile.id });
          if (!user) {
            const email = profile.emails?.[0]?.value || "";
            let candidateUsername = profile.displayName || (email ? email.split("@")[0] : `user_${profile.id.slice(-6)}`);
            const existing = await User.findOne({ username: candidateUsername });
            if (existing) {
              candidateUsername = `${candidateUsername}_${profile.id.slice(-4)}`;
            }
            user = await User.create({
              googleId: profile.id,
              username: candidateUsername,
              email: email,
            });
          }
          return done(null, user);
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
} else {
  console.log("Aviso: Google OAuth 2.0 no está activo aún (faltan credenciales en .env).");
}

// Middleware para verificar autenticación y proteger rutas
function checkAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  // Si no está autorizado, se redirige a la página de inicio/login
  res.redirect("/");
}

// Middleware de demostración para agregar/leer cookies
app.use((req, res, next) => {
  if (!req.cookies.user_device_tracker) {
    res.cookie("user_device_tracker", "lotr_auth_visitor_" + Date.now(), {
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 días
      httpOnly: false, // Accesible para inspeccionar en DevTools
    });
  }
  next();
});

// --- RUTAS ---

// Ruta Principal (Login y Registro)
app.get("/", (req, res) => {
  if (req.isAuthenticated()) {
    return res.redirect("/secrets");
  }
  const cookieData = req.cookies.user_device_tracker || "Sin cookie previa";
  res.render("index", {
    error: req.query.error || null,
    cookieInfo: cookieData,
  });
});

// Registro local con passport-local-mongoose
app.post("/register", (req, res) => {
  const { username, email, password } = req.body;

  if (!username || !password) {
    return res.redirect("/?error=" + encodeURIComponent("Por favor ingresa usuario y contraseña"));
  }

  User.register({ username: username, email: email }, password, (err, user) => {
    if (err) {
      console.error("Error en registro:", err.message);
      return res.redirect("/?error=" + encodeURIComponent(err.message));
    }

    // Al registrarse, se inicia sesión automáticamente y se le da acceso a los secretos
    passport.authenticate("local")(req, res, () => {
      res.cookie("auth_method", "local", { maxAge: 1000 * 60 * 60 * 24, httpOnly: false });
      res.redirect("/secrets");
    });
  });
});

// Login local
app.post("/login", (req, res, next) => {
  passport.authenticate("local", (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      return res.redirect("/?error=" + encodeURIComponent("Usuario o contraseña incorrectos"));
    }
    req.logIn(user, (loginErr) => {
      if (loginErr) return next(loginErr);
      res.cookie("auth_method", "local", { maxAge: 1000 * 60 * 60 * 24, httpOnly: false });
      return res.redirect("/secrets");
    });
  })(req, res, next);
});

// Rutas de Google OAuth 2.0
app.get("/auth/google", (req, res, next) => {
  if (!isGoogleConfigured) {
    return res.send(`
      <h2>Google OAuth 2.0 no está configurado</h2>
      <p>Debes colocar <strong>GOOGLE_CLIENT_ID</strong> y <strong>GOOGLE_CLIENT_SECRET</strong> válidos en tu archivo <code>.env</code>.</p>
      <a href="/">Volver al inicio</a>
    `);
  }
  passport.authenticate("google", { scope: ["profile", "email"] })(req, res, next);
});

app.get(
  "/auth/google/secrets",
  passport.authenticate("google", { failureRedirect: "/?error=ErrorAlAutenticarConGoogle" }),
  (req, res) => {
    // Autenticación con Google exitosa
    res.cookie("auth_method", "google", { maxAge: 1000 * 60 * 60 * 24, httpOnly: false });
    res.redirect("/secrets");
  }
);

// Página de Secretos (Protegida)
app.get("/secrets", checkAuthenticated, (req, res) => {
  const cookieData = req.cookies.user_device_tracker || "user_device_tracker";
  const authMethod = req.cookies.auth_method || "Sesión activa";

  res.render("secrets", {
    user: req.user,
    cookieData: `${cookieData} (Método: ${authMethod})`,
    authMethod: authMethod,
  });
});

// Compatibilidad por si se accede a /secret o /secret.html
app.get("/secret", checkAuthenticated, (req, res) => {
  res.redirect("/secrets");
});

// Extra: Enviar y guardar secretos en la base de datos
app.post("/submit", checkAuthenticated, async (req, res) => {
  try {
    const submittedSecret = req.body.secret;
    const user = await User.findById(req.user.id);
    if (user) {
      user.secret = submittedSecret;
      await user.save();
    }
    res.redirect("/secrets");
  } catch (err) {
    console.error("Error al guardar secreto:", err);
    res.redirect("/secrets");
  }
});

// Cerrar sesión
app.get("/logout", (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    res.clearCookie("auth_method");
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.redirect("/");
    });
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor iniciado y escuchando en http://localhost:${PORT}`);
});
