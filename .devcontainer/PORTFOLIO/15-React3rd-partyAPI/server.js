require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const axios = require("axios");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// Conexión a MongoDB
const mongoUrl = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/StarWarsDB";
mongoose
  .connect(mongoUrl)
  .then(() => {
    console.log("Conectado exitosamente a MongoDB en:", mongoUrl);
    seedInitialData();
  })
  .catch((err) => console.error("Aviso al conectar con MongoDB:", err.message));

// Esquemas de Mongoose
const commentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  text: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const movieSchema = new mongoose.Schema({
  episode: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  year: { type: Number, required: true },
  poster: { type: String, required: true },
  likes: { type: Number, default: 0 },
  dislikes: { type: Number, default: 0 },
  best_character: {
    name: String,
    affiliation: String,
    image: String,
    bio: String,
  },
  comments: [commentSchema],
});

const Movie = mongoose.model("Movie", movieSchema);

// Datos iniciales para sembrar la base de datos
const initialMovies = [
  {
    episode: "1",
    title: "The phantom menace",
    year: 1999,
    poster: "SW1-The_phantom_menace.jpg",
    likes: 18,
    dislikes: 3,
    best_character: {
      name: "Qui-Gon Jinn",
      affiliation: "Jedi",
      image: "Qui-Gon_Jinn.png",
      bio: "Qui-Gon Jinn, a Force-sensitive human male, was a venerable if maverick Jedi Master who lived during the last years of the Republic Era. Adhering to a philosophy centered around the Living Force, Jinn strove to follow the will of the Force.",
    },
    comments: [
      { name: "Darth Maul", text: "Excellent movie, it cracked me in half!" },
    ],
  },
  {
    episode: "2",
    title: "Attack of the clones",
    year: 2002,
    poster: "SW2-Attack_of_the_Clones.jpg",
    likes: 12,
    dislikes: 4,
    best_character: {
      name: "Obi-wan Kenobi",
      affiliation: "Jedi",
      image: "Obi-wan_Kenobi.jpg",
      bio: "Obi-Wan Kenobi was a legendary Force-sensitive human male Jedi Master who served on the Jedi High Council during the final years of the Republic Era.",
    },
    comments: [
      { name: "Count Dooku", text: "Twice the pride, double the fall." },
    ],
  },
  {
    episode: "3",
    title: "Revenge of the Sith",
    year: 2005,
    poster: "SW3-Revenge_of_the_sith.jpg",
    likes: 35,
    dislikes: 2,
    best_character: {
      name: "Anakin Skywalker",
      affiliation: "Sith",
      image: "Anakin_Skywalker.png",
      bio: "Anakin Skywalker was a legendary Force-sensitive human male who was a Jedi Knight and the prophesied Chosen One, before falling to the dark side and becoming Darth Vader.",
    },
    comments: [
      { name: "Mace Windu", text: "Take a seat, young Skywalker." },
    ],
  },
  {
    episode: "4",
    title: "A new hope",
    year: 1977,
    poster: "SW4-A_new_hope.jpg",
    likes: 54,
    dislikes: 1,
    best_character: {
      name: "Leia Organa",
      affiliation: "Rebellion",
      image: "Leia_Organa.jpeg",
      bio: "Leia Skywalker Organa Solo was a Force-sensitive human Alderaanian politician, Jedi, and military leader who served in the Alliance to Restore the Republic.",
    },
    comments: [
      { name: "Han Solo", text: "Great shot kid, that was one in a million!" },
    ],
  },
  {
    episode: "5",
    title: "The empire strikes back",
    year: 1980,
    poster: "SW5-The_empire_strikes_back.jpg",
    likes: 67,
    dislikes: 1,
    best_character: {
      name: "Darth Vader",
      affiliation: "Empire",
      image: "Darth_Vader.jpeg",
      bio: "Once the heroic Jedi Knight named Anakin Skywalker, Darth Vader was transformed into a cybernetically-enhanced Sith Lord enforcing the Emperor's will.",
    },
    comments: [
      { name: "Yoda", text: "Do or do not. There is no try." },
    ],
  },
  {
    episode: "6",
    title: "The return of the Jedi",
    year: 1983,
    poster: "SW6-The_return_of_the_jedi.jpg",
    likes: 48,
    dislikes: 2,
    best_character: {
      name: "Luke Skywalker",
      affiliation: "Jedi",
      image: "Luke_Skywalker.jpeg",
      bio: "Luke Skywalker was a legendary Jedi Master who fought in the Galactic Civil War during the reign of the Galactic Empire and helped redeem his father.",
    },
    comments: [
      { name: "Emperor Palpatine", text: "Your feeble skills are no match for the power of the dark side." },
    ],
  },
];

async function seedInitialData() {
  try {
    const count = await Movie.countDocuments();
    if (count === 0) {
      await Movie.insertMany(initialMovies);
      console.log("Base de datos inicializada con las 6 películas de Star Wars.");
    }
  } catch (err) {
    console.error("Error al inicializar datos:", err.message);
  }
}

// Fallback en memoria si MongoDB no estuviese conectado
let memoryMovies = JSON.parse(JSON.stringify(initialMovies));

// --- RUTAS DE LA API ---

// 1. Obtener todas las películas
app.get("/api/movies", async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const movies = await Movie.find().sort({ episode: 1 });
      return res.json(movies);
    }
  } catch (e) {
    console.warn("Usando fallback de memoria para GET /api/movies");
  }
  return res.json(memoryMovies);
});

// 2. Obtener una película por episodio
app.get("/api/movies/:episode", async (req, res) => {
  const { episode } = req.params;
  try {
    if (mongoose.connection.readyState === 1) {
      const movie = await Movie.findOne({ episode });
      if (movie) return res.json(movie);
    }
  } catch (e) {
    console.warn("Usando fallback de memoria para GET /api/movies/:episode");
  }
  const found = memoryMovies.find((m) => m.episode === episode);
  if (found) return res.json(found);
  return res.status(404).json({ error: "Película no encontrada" });
});

// 3. Dar Like a una película
app.post("/api/movies/:episode/like", async (req, res) => {
  const { episode } = req.params;
  try {
    if (mongoose.connection.readyState === 1) {
      const movie = await Movie.findOneAndUpdate(
        { episode },
        { $inc: { likes: 1 } },
        { new: true }
      );
      if (movie) return res.json({ likes: movie.likes, dislikes: movie.dislikes });
    }
  } catch (e) {}

  const found = memoryMovies.find((m) => m.episode === episode);
  if (found) {
    found.likes += 1;
    return res.json({ likes: found.likes, dislikes: found.dislikes });
  }
  res.status(404).json({ error: "Película no encontrada" });
});

// 4. Dar Dislike a una película
app.post("/api/movies/:episode/dislike", async (req, res) => {
  const { episode } = req.params;
  try {
    if (mongoose.connection.readyState === 1) {
      const movie = await Movie.findOneAndUpdate(
        { episode },
        { $inc: { dislikes: 1 } },
        { new: true }
      );
      if (movie) return res.json({ likes: movie.likes, dislikes: movie.dislikes });
    }
  } catch (e) {}

  const found = memoryMovies.find((m) => m.episode === episode);
  if (found) {
    found.dislikes += 1;
    return res.json({ likes: found.likes, dislikes: found.dislikes });
  }
  res.status(404).json({ error: "Película no encontrada" });
});

// 5. Agregar un comentario persistente en MongoDB
app.post("/api/movies/:episode/comments", async (req, res) => {
  const { episode } = req.params;
  const { name, text } = req.body;

  if (!name || !text) {
    return res.status(400).json({ error: "Nombre y comentario son obligatorios" });
  }

  const newComment = { name: name.trim(), text: text.trim(), createdAt: new Date() };

  try {
    if (mongoose.connection.readyState === 1) {
      const movie = await Movie.findOneAndUpdate(
        { episode },
        { $push: { comments: newComment } },
        { new: true }
      );
      if (movie) return res.status(201).json(movie.comments);
    }
  } catch (e) {}

  const found = memoryMovies.find((m) => m.episode === episode);
  if (found) {
    found.comments.push(newComment);
    return res.status(201).json(found.comments);
  }
  res.status(404).json({ error: "Película no encontrada" });
});

// 6. Integración con API externa (3rd Party API): Star Wars API (SWAPI)
const episodeToSwapiId = {
  "4": 1, // A New Hope
  "5": 2, // Empire Strikes Back
  "6": 3, // Return of the Jedi
  "1": 4, // The Phantom Menace
  "2": 5, // Attack of the Clones
  "3": 6, // Revenge of the Sith
};

app.get("/api/movies/:episode/swapi", async (req, res) => {
  const { episode } = req.params;
  const swapiId = episodeToSwapiId[episode];

  if (!swapiId) {
    return res.status(400).json({ error: "Episodio no mapeado a SWAPI" });
  }

  try {
    // Consulta a la API pública de Star Wars con timeout
    const response = await axios.get(`https://swapi.py4e.com/api/films/${swapiId}/`, {
      timeout: 4000,
    });

    const data = response.data;
    return res.json({
      source: "Star Wars API (SWAPI - 3rd Party)",
      director: data.director,
      producer: data.producer,
      release_date: data.release_date,
      opening_crawl: data.opening_crawl,
      planets_count: data.planets?.length || 0,
      characters_count: data.characters?.length || 0,
      species_count: data.species?.length || 0,
    });
  } catch (err) {
    console.warn(`SWAPI no respondió para el film ${swapiId}, usando respuesta estructurada de fallback.`);
    // Fallback elegante en caso de problemas de red o caída del servicio externo
    const fallbackTrivia = {
      "1": { director: "George Lucas", producer: "Rick McCallum", planets_count: 3, characters_count: 34 },
      "2": { director: "George Lucas", producer: "Rick McCallum", planets_count: 5, characters_count: 40 },
      "3": { director: "George Lucas", producer: "Rick McCallum", planets_count: 4, characters_count: 35 },
      "4": { director: "George Lucas", producer: "Gary Kurtz, Rick McCallum", planets_count: 3, characters_count: 18 },
      "5": { director: "Irvin Kershner", producer: "Gary Kurtz, Rick McCallum", planets_count: 4, characters_count: 16 },
      "6": { director: "Richard Marquand", producer: "Howard G. Kazanjian, George Lucas", planets_count: 5, characters_count: 20 },
    };

    const trivia = fallbackTrivia[episode] || { director: "George Lucas", producer: "Lucasfilm", planets_count: 3, characters_count: 20 };
    return res.json({
      source: "SWAPI Fallback Cache",
      director: trivia.director,
      producer: trivia.producer,
      opening_crawl: "A long time ago in a galaxy far, far away....",
      planets_count: trivia.planets_count,
      characters_count: trivia.characters_count,
      species_count: 5,
    });
  }
});

// Para cualquier otra ruta, servir el cliente React
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Servidor Star Wars 15-React3rd-partyAPI corriendo en http://localhost:${PORT}`);
});
