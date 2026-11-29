const express = require("express");
const app = express();
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

// Middleware setup
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.engine("ejs", require("ejs").renderFile);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

const mongoUrl = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/f1";
mongoose
  .connect(mongoUrl)
  .then(() => console.log("Connected to MongoDB successfully"))
  .catch((err) => console.error("MongoDB connection error:", err.message));

// Definition of schemas (strictly as required)
const teamSchema = new mongoose.Schema({
  id: Number,
  name: String,
  nationality: String,
  url: String,
});
teamSchema.set("strictQuery", true);

const driverSchema = new mongoose.Schema({
  num: Number,
  code: String,
  forename: String,
  surname: String,
  dob: Date,
  nationality: String,
  url: String,
  team: teamSchema,
});
driverSchema.set("strictQuery", true);

const Team = mongoose.model("Team", teamSchema);
const Driver = mongoose.model("Driver", driverSchema);

// Countries catalog provided in original code
const countries = [
  { code: "ENG", label: "England" },
  { code: "SPA", label: "Spain" },
  { code: "GER", label: "Germany" },
  { code: "FRA", label: "France" },
  { code: "MEX", label: "Mexico" },
  { code: "AUS", label: "Australia" },
  { code: "FIN", label: "Finland" },
  { code: "NET", label: "Netherlands" },
  { code: "CAN", label: "Canada" },
  { code: "MON", label: "Monaco" },
  { code: "THA", label: "Thailand" },
  { code: "JAP", label: "Japan" },
  { code: "CHI", label: "China" },
  { code: "USA", label: "USA" },
  { code: "DEN", label: "Denmark" },
];

// Map nationalities found in CSV to country codes
const nationalityToCode = {
  British: "ENG",
  Spanish: "SPA",
  German: "GER",
  French: "FRA",
  Mexican: "MEX",
  Australian: "AUS",
  Finnish: "FIN",
  Danish: "DEN",
  Dutch: "NET",
  Canadian: "CAN",
  Monegasque: "MON",
  Thai: "THA",
  Japanese: "JAP",
  Chinese: "CHI",
  American: "USA",
};

// Initial teams data matching the F1 2023 grid
const defaultTeams = [
  { id: 1, name: "Mercedes", nationality: "GER", url: "https://en.wikipedia.org/wiki/Mercedes-Benz_in_Formula_One" },
  { id: 2, name: "Aston Martin", nationality: "ENG", url: "https://en.wikipedia.org/wiki/Aston_Martin_in_Formula_One" },
  { id: 3, name: "Alpine", nationality: "FRA", url: "https://en.wikipedia.org/wiki/Alpine_F1_Team" },
  { id: 4, name: "Haas", nationality: "USA", url: "https://en.wikipedia.org/wiki/Haas_F1_Team" },
  { id: 5, name: "Red Bull", nationality: "AUT", url: "https://en.wikipedia.org/wiki/Red_Bull_Racing" },
  { id: 6, name: "Alpha Tauri", nationality: "ITA", url: "https://en.wikipedia.org/wiki/Scuderia_AlphaTauri" },
  { id: 7, name: "Alpha Romeo", nationality: "SWI", url: "https://en.wikipedia.org/wiki/Alfa_Romeo_in_Formula_One" },
  { id: 8, name: "Ferrari", nationality: "ITA", url: "https://en.wikipedia.org/wiki/Scuderia_Ferrari" },
  { id: 9, name: "McLaren", nationality: "ENG", url: "https://en.wikipedia.org/wiki/McLaren" },
  { id: 10, name: "Williams", nationality: "ENG", url: "https://en.wikipedia.org/wiki/Williams_Grand_Prix_Engineering" },
];

/**
 * Parses date in DD/MM/YYYY format from the CSV file.
 */
function parseCSVDate(dateStr) {
  if (!dateStr) return null;
  const parts = dateStr.trim().split("/");
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    return new Date(Date.UTC(year, month, day));
  }
  return new Date(dateStr);
}

/**
 * Seeds the database using public/data/f1_2023.csv and default teams.
 */
async function seedDatabase() {
  console.log("Seeding database from CSV and defaults...");
  // 1. Seed teams if empty
  const teamCount = await Team.countDocuments();
  if (teamCount === 0) {
    await Team.insertMany(defaultTeams);
    console.log(`Inserted ${defaultTeams.length} teams.`);
  }

  // 2. Fetch all teams to associate with drivers
  const existingTeams = await Team.find();

  // 3. Read and parse CSV
  const csvPath = path.join(__dirname, "public", "data", "f1_2023.csv");
  if (!fs.existsSync(csvPath)) {
    console.warn(`CSV file not found at ${csvPath}`);
    return;
  }

  const fileContent = fs.readFileSync(csvPath, "utf-8");
  const lines = fileContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length <= 1) return; // Only header or empty

  const driversToInsert = [];

  // Line 0 is header: number,code,forename,surname,dob,nationality,url,current_team
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    if (cols.length < 8) continue;

    const num = parseInt(cols[0].trim(), 10);
    const code = cols[1].trim();
    const forename = cols[2].trim();
    const surname = cols[3].trim();
    const dob = parseCSVDate(cols[4].trim());
    const rawNation = cols[5].trim();
    const nationality = nationalityToCode[rawNation] || rawNation;
    const url = cols[6].trim();
    const currentTeamName = cols[7].trim();

    // Match team if not N/A
    let matchedTeam = null;
    if (currentTeamName && currentTeamName !== "N/A") {
      matchedTeam = existingTeams.find(
        (t) => t.name.toLowerCase() === currentTeamName.toLowerCase()
      );
    }

    driversToInsert.push({
      num,
      code,
      forename,
      surname,
      dob,
      nationality,
      url,
      team: matchedTeam
        ? {
            id: matchedTeam.id,
            name: matchedTeam.name,
            nationality: matchedTeam.nationality,
            url: matchedTeam.url,
          }
        : null,
    });
  }

  if (driversToInsert.length > 0) {
    await Driver.insertMany(driversToInsert);
    console.log(`Inserted ${driversToInsert.length} drivers from CSV.`);
  }
}

/**
 * Requirement 8: Middleware method to handle loading of the data when landing on root path.
 */
async function loadInitialData(req, res, next) {
  try {
    const driverCount = await Driver.countDocuments();
    if (driverCount === 0) {
      console.log("Empty DB detected on root visit. Invoking CSV loader...");
      await seedDatabase();
    }
    next();
  } catch (err) {
    console.error("Error in loadInitialData middleware:", err);
    next(err);
  }
}

// Helper to look up country label
function getCountryLabel(code) {
  const c = countries.find((item) => item.code === code);
  return c ? c.label : code;
}

// ROOT ROUTE: uses loadInitialData middleware and renders index.ejs
app.get("/", loadInitialData, async (req, res) => {
  try {
    const drivers = await Driver.find().sort({ num: 1 });
    const teams = await Team.find().sort({ id: 1 });

    res.render("index", {
      drivers,
      teams,
      countries,
      getCountryLabel,
    });
  } catch (err) {
    console.error("Error fetching data:", err);
    res.status(500).send("Internal Server Error: " + err.message);
  }
});

// CREATE DRIVER: handles both form submissions and JSON requests
app.post("/driver", async (req, res) => {
  try {
    const { num, code, name, lname, dob, url, nation, team } = req.body;

    let matchedTeam = null;
    if (team) {
      matchedTeam = await Team.findOne({
        $or: [{ name: team }, { _id: mongoose.isValidObjectId(team) ? team : null }],
      });
    }

    const newDriver = new Driver({
      num: parseInt(num, 10),
      code: code ? code.toUpperCase() : "",
      forename: name || "",
      surname: lname || "",
      dob: dob ? new Date(dob) : null,
      nationality: nation || "",
      url: url || "",
      team: matchedTeam
        ? {
            id: matchedTeam.id,
            name: matchedTeam.name,
            nationality: matchedTeam.nationality,
            url: matchedTeam.url,
          }
        : null,
    });

    await newDriver.save();

    if (req.headers.accept && req.headers.accept.includes("application/json")) {
      return res.status(201).json({ success: true, driver: newDriver });
    }
    res.redirect("/");
  } catch (err) {
    console.error("Error creating driver:", err);
    if (req.headers.accept && req.headers.accept.includes("application/json")) {
      return res.status(500).json({ success: false, error: err.message });
    }
    res.status(500).send("Error creating driver: " + err.message);
  }
});

// UPDATE DRIVER: handles inline edits via PUT and POST fallback
async function handleDriverUpdate(req, res) {
  try {
    const { id } = req.params;
    const { num, code, forename, surname, name, lname, dob, url, nationality, nation, team } = req.body;

    const driver = await Driver.findById(id);
    if (!driver) {
      return res.status(404).json({ success: false, error: "Driver not found" });
    }

    if (num !== undefined) driver.num = parseInt(num, 10);
    if (code !== undefined) driver.code = code.toUpperCase();
    if (forename !== undefined) driver.forename = forename;
    else if (name !== undefined) driver.forename = name;

    if (surname !== undefined) driver.surname = surname;
    else if (lname !== undefined) driver.surname = lname;

    if (dob !== undefined) driver.dob = dob ? new Date(dob) : null;
    if (url !== undefined) driver.url = url;

    const chosenNation = nationality !== undefined ? nationality : nation;
    if (chosenNation !== undefined) driver.nationality = chosenNation;

    if (team !== undefined) {
      if (!team || team === "N/A" || team === "none") {
        driver.team = null;
      } else {
        const matchedTeam = await Team.findOne({
          $or: [{ name: team }, { _id: mongoose.isValidObjectId(team) ? team : null }],
        });
        if (matchedTeam) {
          driver.team = {
            id: matchedTeam.id,
            name: matchedTeam.name,
            nationality: matchedTeam.nationality,
            url: matchedTeam.url,
          };
        }
      }
    }

    await driver.save();

    if (req.headers.accept && req.headers.accept.includes("application/json")) {
      return res.json({ success: true, driver });
    }
    res.redirect("/");
  } catch (err) {
    console.error("Error updating driver:", err);
    res.status(500).json({ success: false, error: err.message });
  }
}

app.put("/driver/:id", handleDriverUpdate);
app.post("/driver/:id/update", handleDriverUpdate);

// DELETE DRIVER
async function handleDriverDelete(req, res) {
  try {
    const { id } = req.params;
    await Driver.findByIdAndDelete(id);

    if (req.headers.accept && req.headers.accept.includes("application/json")) {
      return res.json({ success: true });
    }
    res.redirect("/");
  } catch (err) {
    console.error("Error deleting driver:", err);
    res.status(500).json({ success: false, error: err.message });
  }
}

app.delete("/driver/:id", handleDriverDelete);
app.post("/driver/:id/delete", handleDriverDelete);

// RESET DATABASE: deletes existing data and re-seeds from CSV
app.post("/reset-db", async (req, res) => {
  try {
    await Driver.deleteMany({});
    await Team.deleteMany({});
    await seedDatabase();
    res.redirect("/");
  } catch (err) {
    console.error("Error resetting DB:", err);
    res.status(500).send("Error resetting DB: " + err.message);
  }
});

// JSON API endpoints
app.get("/api/drivers", async (req, res) => {
  const drivers = await Driver.find().sort({ num: 1 });
  res.json(drivers);
});

app.get("/api/teams", async (req, res) => {
  const teams = await Team.find().sort({ id: 1 });
  res.json(teams);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, (err) => {
  if (err) console.error("Error starting server:", err);
  else console.log(`Listening on port ${PORT}`);
});
