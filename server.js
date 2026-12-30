const express = require("express");
const dotenv = require("dotenv");
const { GoogleGenAI } = require("@google/genai");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// ================= MIDDLEWARE =================
app.use(express.json({ limit: "12mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

// ================= API CONFIG =================
const apiKey = process.env.GEMINI_API_KEY;
const JWT_SECRET = process.env.JWT_SECRET;

if (!apiKey || !JWT_SECRET) {
    console.error("❌ Environment configuration missing!");
    process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });
const MODEL = "gemini-3.5-flash-lite";

// ================= DATABASE =================
const db = new sqlite3.Database(
    path.join(__dirname, "users.db"),
    (err) => {
        if (err) {
            console.error("Database error:", err.message);
        } else {
            console.log("✅ Database connected");
        }
    }
);

db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
});

// ================= JWT AUTH =================
function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({
            error: "Please login first"
        });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({
                error: "Invalid or expired token"
            });
        }

        req.user = user;
        next();
    });
}

// ================= HEALTH CHECK =================
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "OK",
        message: "AI Chatbot server is running"
    });
});

// ================= SIGN UP =================
app.post("/signup", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                error: "All fields are required"
            });
        }

        if (password.length < 8 || password.length > 128) {
            return res.status(400).json({
                error: "Password must be 8 to 128 characters"
            });
        }

        const cleanEmail = email.trim().toLowerCase();
        const cleanName = name.trim();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                error: "Enter a valid email address"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        db.run(
            `INSERT INTO users (name, email, password)
             VALUES (?, ?, ?)`,
            [cleanName, cleanEmail, hashedPassword],
            function (err) {
                if (err) {
                    if (err.code === "SQLITE_CONSTRAINT") {
                        return res.status(409).json({
                            error: "Email already registered. Please login."
                        });
                    }

                    console.error("Signup database error:", err);

                    return res.status(500).json({
                        error: "Signup failed"
                    });
                }

                const user = {
                    id: this.lastID,
                    name: cleanName,
                    email: cleanEmail
                };

                const token = jwt.sign(
                    { id: user.id, email: user.email },
                    JWT_SECRET,
                    { expiresIn: "7d" }
                );

                res.status(201).json({
                    message: "Account created successfully",
                    token,
                    user
                });
            }
        );

    } catch (error) {
        console.error("Signup error:", error);

        res.status(500).json({
            error: "Server error during signup"
        });
    }
});

// ================= LOGIN =================
app.post("/login", (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            error: "Email and password are required"
        });
    }

    const cleanEmail = email.trim().toLowerCase();

    db.get(
        "SELECT * FROM users WHERE email = ?",
        [cleanEmail],
        async (err, user) => {
            if (err) {
                console.error("Login database error:", err);

                return res.status(500).json({
                    error: "Database error"
                });
            }

            if (!user) {
                return res.status(401).json({
                    error: "Invalid email or password"
                });
            }

            try {
                const validPassword = await bcrypt.compare(
                    password,
                    user.password
                );

                if (!validPassword) {
                    return res.status(401).json({
                        error: "Invalid email or password"
                    });
                }

                const token = jwt.sign(
                    { id: user.id, email: user.email },
                    JWT_SECRET,
                    { expiresIn: "7d" }
                );

                res.json({
                    message: "Login successful",
                    token,
                    user: {
                        id: user.id,
                        name: user.name,
                        email: user.email
                    }
                });

            } catch (error) {
                console.error("Login error:", error);

                res.status(500).json({
                    error: "Login failed"
                });
            }
        }
    );
});

// ================= USER PROFILE =================
app.get("/profile", authenticateToken, (req, res) => {
    db.get(
        "SELECT id, name, email, created_at FROM users WHERE id = ?",
        [req.user.id],
        (err, user) => {
            if (err) {
                return res.status(500).json({
                    error: "Database error"
                });
            }

            if (!user) {
                return res.status(404).json({
                    error: "User not found"
                });
            }

            res.json({ user });
        }
    );
});

// ================= UPDATE PROFILE =================
app.put("/profile", authenticateToken, (req, res) => {
    const { name } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({
            error: "Name is required"
        });
    }

    db.run(
        "UPDATE users SET name = ? WHERE id = ?",
        [name.trim(), req.user.id],
        function (err) {
            if (err) {
                console.error("Profile update error:", err);

                return res.status(500).json({
                    error: "Profile update failed"
                });
            }

            res.json({
                message: "Profile updated successfully",
                user: {
                    id: req.user.id,
                    name: name.trim(),
                    email: req.user.email
                }
            });
        }
    );
});

// ================= GEMINI RETRY =================
async function generateWithRetry(contents) {
    let lastError;

    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            return await ai.models.generateContent({
                model: MODEL,
                contents: contents
            });

        } catch (error) {
            lastError = error;

            const status = Number(error.status || error.code);

            if (
                status !== 429 &&
                status !== 503 &&
                status !== 500
            ) {
                throw error;
            }

            if (attempt < 3) {
                await new Promise(resolve =>
                    setTimeout(resolve, attempt * 2000)
                );
            }
        }
    }

    throw lastError;
}

// ================= AI CHAT =================
app.post("/chat", async (req, res) => {
    try {
        const { message, language } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({
                error: "Message is required"
            });
        }

        const prompt = `
You are a helpful AI chatbot.

Reply in this language: ${language || "English"}.

Give clear, friendly and useful answers.
Explain difficult topics in simple words.

User message:
${message}
`;

        const result = await generateWithRetry(prompt);

        res.json({
            reply: result.text ||
                "Sorry, I couldn't generate a response."
        });

    } catch (error) {
        console.error("Chat error:", error);

        res.status(500).json({
            error: "AI response failed. Please try again."
        });
    }
});

// ================= IMAGE ANALYSIS =================
app.post("/analyze-image", async (req, res) => {
    try {
        const { image, message, language } = req.body;

        if (!image) {
            return res.status(400).json({
                error: "Image is required"
            });
        }

        const matches = image.match(
            /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/i
        );

        if (!matches) {
            return res.status(400).json({
                error: "Invalid image format"
            });
        }

        const mimeType = matches[1].toLowerCase();
        const base64Data = matches[2];

        const prompt = `
Analyze this image carefully.

User question: ${message || "Explain this image."}

Reply in: ${language || "English"}.

Give a clear and helpful answer.
`;

        const result = await generateWithRetry([
            {
                inlineData: {
                    mimeType: mimeType,
                    data: base64Data
                }
            },
            { text: prompt }
        ]);

        res.json({
            reply: result.text || "Unable to analyze image."
        });

    } catch (error) {
        console.error("Image analysis error:", error);

        res.status(500).json({
            error: "Image analysis failed. Please try again."
        });
    }
});

// ================= HOME =================
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

// ================= SERVER =================
app.listen(PORT, "0.0.0.0", () => {
    console.log("--------------------------------");
    console.log("🚀 AI Chatbot Server Started");
    console.log(`🌐 Server running on port ${PORT}`);
    console.log("--------------------------------");
});
