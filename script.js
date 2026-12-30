"use strict";

// =====================================================
// AI SMART ASSISTANT - COMPLETE SCRIPT
// PART 1: API + AUTH + CHAT + VOICE BUTTONS
// =====================================================

const API_BASE = window.location.origin;

let currentUser = null;
let authToken = localStorage.getItem("authToken") || null;
let selectedImage = null;
let currentChatId = null;
let chatHistory = [];
let recognition = null;
let isListening = false;

// =====================================================
// LANGUAGE
// =====================================================

const supportedLanguages = {
    English: "en-US",
    Tamil: "ta-IN"
};

function getSelectedLanguage() {
    return localStorage.getItem("language") || "English";
}

function getLanguageCode(language) {
    return supportedLanguages[language] || "en-US";
}

function saveLanguage() {
    const select = document.getElementById("languageSelect");
    if (!select) return;

    localStorage.setItem("language", select.value);

    const settings = document.getElementById("settingsLanguage");
    if (settings) settings.value = select.value;
}

function changeSettingsLanguage() {
    const select = document.getElementById("settingsLanguage");
    if (!select) return;

    localStorage.setItem("language", select.value);

    const mainSelect = document.getElementById("languageSelect");
    if (mainSelect) mainSelect.value = select.value;
}

// =====================================================
// API REQUEST
// =====================================================

async function apiRequest(endpoint, options = {}) {

    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.message || data.error || "Request failed"
        );
    }

    return data;
}

// =====================================================
// AUTHENTICATION
// =====================================================

function showAuthForm(type) {

    const loginForm = document.getElementById("loginForm");
    const signupForm = document.getElementById("signupForm");

    if (!loginForm || !signupForm) return;

    loginForm.hidden = type !== "login";
    signupForm.hidden = type !== "signup";

    document.getElementById("loginTab")
        ?.classList.toggle("active", type === "login");

    document.getElementById("signupTab")
        ?.classList.toggle("active", type === "signup");
}

function saveLogin(data) {

    if (!data.token || !data.user) {
        throw new Error("Invalid server response.");
    }

    authToken = data.token;
    currentUser = data.user;

    localStorage.setItem("authToken", authToken);
    localStorage.setItem("authUser", JSON.stringify(currentUser));
}

async function signupUser(event) {

    event?.preventDefault();

    const name = document.getElementById("signupName").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;

    const message = document.getElementById("signupMessage");
    const button = document.getElementById("signupBtn");

    if (!name || !email || password.length < 6) {
        message.textContent =
            "Enter valid details. Password must be at least 6 characters.";
        return;
    }

    button.disabled = true;
    button.textContent = "Creating Account...";

    try {

        const data = await apiRequest("/signup", {
            method: "POST",
            body: JSON.stringify({ name, email, password })
        });

        saveLogin(data);

        message.textContent = "Account created successfully!";
        document.getElementById("signupForm").reset();

        openLearningPage();

    } catch (error) {

        message.textContent = error.message;

    } finally {

        button.disabled = false;
        button.textContent = "Create Account";
    }
}

async function loginUser(event) {

    event?.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    const message = document.getElementById("loginMessage");
    const button = document.getElementById("loginBtn");

    if (!email || !password) {
        message.textContent = "Please enter email and password.";
        return;
    }

    button.disabled = true;
    button.textContent = "Logging in...";

    try {

        const data = await apiRequest("/login", {
            method: "POST",
            body: JSON.stringify({ email, password })
        });

        saveLogin(data);

        message.textContent = "Login successful!";
        openLearningPage();

    } catch (error) {

        message.textContent = error.message;

    } finally {

        button.disabled = false;
        button.textContent = "Login";
    }
}

function logoutUser() {

    if (!confirm("Are you sure you want to logout?")) return;

    stopSpeaking();

    authToken = null;
    currentUser = null;

    localStorage.removeItem("authToken");
    localStorage.removeItem("authUser");

    document.getElementById("mainApp").hidden = true;
    document.getElementById("learningPage").hidden = true;
    document.getElementById("authPage").hidden = false;

    showAuthForm("login");
}

// =====================================================
// LEARNING PAGE
// =====================================================

function openLearningPage() {

    document.getElementById("authPage").hidden = true;
    document.getElementById("learningPage").hidden = false;
    document.getElementById("mainApp").hidden = true;

    if (!currentUser) return;

    const category = localStorage.getItem(
        `learning_${currentUser.id}_category`
    );

    const subject = localStorage.getItem(
        `learning_${currentUser.id}_subject`
    );

    if (category && subject) {
        openMainApp();
    }
}

function saveLearningSelection() {

    const category = document.getElementById("learningCategory").value;
    const subject = document.getElementById("learningSubject").value;

    const message = document.getElementById("learningMessage");

    if (!category || !subject) {
        message.textContent = "Please select category and subject.";
        return;
    }

    if (!currentUser) {
        message.textContent = "Please login again.";
        return;
    }

    localStorage.setItem(
        `learning_${currentUser.id}_category`,
        category
    );

    localStorage.setItem(
        `learning_${currentUser.id}_subject`,
        subject
    );

    openMainApp();
}

// =====================================================
// MAIN APPLICATION
// =====================================================

function openMainApp() {

    document.getElementById("authPage").hidden = true;
    document.getElementById("learningPage").hidden = true;
    document.getElementById("mainApp").hidden = false;

    const language = getSelectedLanguage();

    const languageSelect = document.getElementById("languageSelect");
    const settingsLanguage = document.getElementById("settingsLanguage");

    if (languageSelect) languageSelect.value = language;
    if (settingsLanguage) settingsLanguage.value = language;

    loadTheme();
    loadChatHistory();
    loadProfile();

    showWelcome();
}

function showWelcome() {

    document.getElementById("welcome").hidden = false;
    document.getElementById("chatBox").hidden = true;
}

// =====================================================
// CHAT HISTORY
// =====================================================

function getChatStorageKey() {

    return currentUser
        ? `aiChats_${currentUser.id}`
        : "aiChats";
}

function loadChatHistory() {

    try {

        chatHistory = JSON.parse(
            localStorage.getItem(getChatStorageKey()) || "[]"
        );

        if (!Array.isArray(chatHistory)) {
            chatHistory = [];
        }

    } catch {

        chatHistory = [];
    }

    renderChatHistory();
}

function saveChatHistory() {

    localStorage.setItem(
        getChatStorageKey(),
        JSON.stringify(chatHistory)
    );

    renderChatHistory();
}

function renderChatHistory() {

    const container = document.getElementById("chatHistory");

    if (!container) return;

    container.innerHTML = "";

    chatHistory.forEach(chat => {

        const item = document.createElement("div");
        item.className = "history-item";

        const title = document.createElement("button");
        title.type = "button";
        title.textContent = chat.title || "New Chat";
        title.onclick = () => openChat(chat.id);

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "🗑️";
        deleteButton.title = "Delete Chat";
        deleteButton.onclick = () => deleteChat(chat.id);

        item.appendChild(title);
        item.appendChild(deleteButton);

        container.appendChild(item);
    });
}

function createNewChat() {

    currentChatId = Date.now().toString();

    chatHistory.unshift({
        id: currentChatId,
        title: "New Chat",
        messages: [],
        date: new Date().toISOString()
    });

    saveChatHistory();

    document.getElementById("chatMessages").innerHTML = "";

    document.getElementById("welcome").hidden = false;
    document.getElementById("chatBox").hidden = true;

    removeImage();
}

function clearChat() {
    createNewChat();
}

function getCurrentChat() {

    if (!currentChatId) {
        createNewChat();
    }

    return chatHistory.find(chat => chat.id === currentChatId);
}

function openChat(id) {

    const chat = chatHistory.find(item => item.id === id);

    if (!chat) return;

    currentChatId = id;

    document.getElementById("welcome").hidden = true;
    document.getElementById("chatBox").hidden = false;

    const container = document.getElementById("chatMessages");

    container.innerHTML = "";

    chat.messages.forEach(message => {
        addMessageToScreen(message.text, message.sender, false);
    });
}

function deleteChat(id) {

    if (!confirm("Delete this chat?")) return;

    chatHistory = chatHistory.filter(chat => chat.id !== id);

    if (currentChatId === id) {
        currentChatId = null;
        createNewChat();
    } else {
        saveChatHistory();
    }
}

// =====================================================
// CHAT MESSAGE + PLAY + STOP BUTTONS
// =====================================================

function addMessageToScreen(text, sender, save = true) {

    document.getElementById("welcome").hidden = true;
    document.getElementById("chatBox").hidden = false;

    const container = document.getElementById("chatMessages");

    const messageDiv = document.createElement("div");

    messageDiv.className = sender === "user"
        ? "message user-message"
        : "message bot-message";

    const content = document.createElement("div");

    content.className = "message-content";
    content.textContent = text;

    messageDiv.appendChild(content);

    if (sender === "bot") {

        const speakButton = document.createElement("button");

        speakButton.type = "button";
        speakButton.textContent = "🔊";
        speakButton.title = "Play voice";

        speakButton.onclick = () => {
            speakMessage(text);
        };

        const stopButton = document.createElement("button");

        stopButton.type = "button";
        stopButton.textContent = "⏹";
        stopButton.title = "Stop voice";

        stopButton.onclick = () => {
            stopSpeaking();
        };

        messageDiv.appendChild(speakButton);
        messageDiv.appendChild(stopButton);
    }

    container.appendChild(messageDiv);

    container.scrollTop = container.scrollHeight;

    if (save) {

        const chat = getCurrentChat();

        chat.messages.push({
            sender,
            text,
            date: new Date().toISOString()
        });

        if (chat.title === "New Chat" && sender === "user") {
            chat.title = text.substring(0, 35) || "Image Chat";
        }

        saveChatHistory();
    }
}

// =====================================================
// AI CHAT
// =====================================================

async function sendMessage() {

    const input = document.getElementById("userInput");

    const message = input.value.trim();

    if (!message && !selectedImage) return;

    if (!authToken) {
        alert("Please login again.");
        showAuthPage();
        return;
    }

    const button = document.getElementById("sendBtn");
    const language = getSelectedLanguage();

    button.disabled = true;
    button.textContent = "Sending...";

    input.value = "";

    addMessageToScreen(
        message || "Please analyse this image.",
        "user"
    );

    const imageData = selectedImage;

    removeImage();

    try {

        let data;

        if (imageData) {

            data = await apiRequest("/analyze-image", {
                method: "POST",
                body: JSON.stringify({
                    image: imageData,
                    message: message || "Describe this image.",
                    language
                })
            });

        } else {

            data = await apiRequest("/chat", {
                method: "POST",
                body: JSON.stringify({
                    message,
                    language
                })
            });
        }

        if (!data.reply) {
            throw new Error("AI response is empty.");
        }

        addMessageToScreen(data.reply, "bot");

    } catch (error) {

        addMessageToScreen(
            "Sorry! " + error.message,
            "bot"
        );

    } finally {

        button.disabled = false;
        button.textContent = "Send";

        input.focus();
    }
}

function askQuestion(question) {

    document.getElementById("userInput").value = question;

    sendMessage();
}

// =====================================================
// PART 1 END - PART 2 GOES BELOW
// =====================================================
// =====================================================
// AI SMART ASSISTANT - COMPLETE SCRIPT
// PART 2: VOICE + IMAGE + PROFILE + SETTINGS
// =====================================================

// =====================================================
// VOICE INPUT
// =====================================================

function startVoiceInput() {

    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        alert("Voice input is not supported in this browser.");
        return;
    }

    if (isListening) {
        recognition?.stop();
        return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = getLanguageCode(getSelectedLanguage());
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
        isListening = true;
    };

    recognition.onresult = event => {

        const transcript = event.results[0][0].transcript;

        const input = document.getElementById("userInput");

        if (input) {
            input.value = transcript;
        }
    };

    recognition.onerror = event => {
        console.error("Voice error:", event.error);
    };

    recognition.onend = () => {
        isListening = false;
    };

    recognition.start();
}

// =====================================================
// VOICE OUTPUT - PLAY
// =====================================================

function speakMessage(message) {

    if (!message) return;

    stopSpeaking();

    const language = getLanguageCode(getSelectedLanguage());

    // Android Text To Speech
    if (
        window.AndroidTTS &&
        typeof window.AndroidTTS.speak === "function"
    ) {

        try {
            window.AndroidTTS.speak(String(message), language);
            return;
        } catch (error) {
            console.error("Android voice error:", error);
        }
    }

    // Chrome Browser Text To Speech
    if ("speechSynthesis" in window) {

        const speech = new SpeechSynthesisUtterance(
            String(message)
        );

        speech.lang = language;
        speech.rate = 1;
        speech.pitch = 1;

        window.speechSynthesis.speak(speech);

    } else {

        alert("Voice output is not supported.");
    }
}

// =====================================================
// VOICE OUTPUT - STOP
// =====================================================

function stopSpeaking() {

    // Stop Chrome voice
    if ("speechSynthesis" in window) {

        window.speechSynthesis.cancel();
    }

    // Stop Android voice
    if (
        window.AndroidTTS &&
        typeof window.AndroidTTS.stop === "function"
    ) {

        try {
            window.AndroidTTS.stop();
        } catch (error) {
            console.error("Android stop error:", error);
        }
    }
}

// =====================================================
// IMAGE UPLOAD
// =====================================================

function previewImage(event) {

    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        alert("Please select an image file.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("Image size must be below 5 MB.");
        event.target.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = () => {

        selectedImage = reader.result;

        const preview = document.getElementById("imagePreview");
        const box = document.getElementById("imagePreviewBox");

        if (preview) preview.src = selectedImage;
        if (box) box.hidden = false;
    };

    reader.readAsDataURL(file);
}

function removeImage() {

    selectedImage = null;

    const preview = document.getElementById("imagePreview");
    const box = document.getElementById("imagePreviewBox");
    const input = document.getElementById("imageInput");

    if (preview) preview.src = "";
    if (box) box.hidden = true;
    if (input) input.value = "";
}

// =====================================================
// PROFILE
// =====================================================

async function loadProfile() {

    if (!currentUser) return;

    const nameElement = document.getElementById("profileName");

    if (nameElement) {

        if ("value" in nameElement) {
            nameElement.value = currentUser.name || "User";
        } else {
            nameElement.textContent = currentUser.name || "User";
        }
    }
}

async function updateProfile() {

    const nameElement = document.getElementById("profileName");
    const message = document.getElementById("profileMessage");

    if (!nameElement || !currentUser) return;

    const name = nameElement.value.trim();

    if (!name) {
        if (message) {
            message.textContent = "Please enter your name.";
        }
        return;
    }

    try {

        const data = await apiRequest("/profile", {
            method: "PUT",
            body: JSON.stringify({ name })
        });

        currentUser = data.user || {
            ...currentUser,
            name
        };

        localStorage.setItem(
            "authUser",
            JSON.stringify(currentUser)
        );

        if (message) {
            message.textContent = "Profile updated successfully.";
        }

    } catch (error) {

        if (message) {
            message.textContent = error.message;
        }
    }
}

// =====================================================
// SETTINGS NAVIGATION
// =====================================================

function hideAllPanels() {

    const ids = [
        "settingsPanel",
        "profilePage",
        "settingsPage",
        "aboutPage"
    ];

    ids.forEach(id => {

        const element = document.getElementById(id);

        if (element) {
            element.hidden = true;
        }
    });
}

function showSettings() {

    hideAllPanels();

    const panel = document.getElementById("settingsPanel");

    if (panel) panel.hidden = false;
}

function showProfile() {

    hideAllPanels();

    const page = document.getElementById("profilePage");

    if (page) page.hidden = false;

    loadProfile();
}

function showSettingsPage() {

    hideAllPanels();

    const page = document.getElementById("settingsPage");

    if (page) page.hidden = false;
}

function showAbout() {

    hideAllPanels();

    const page = document.getElementById("aboutPage");

    if (page) page.hidden = false;
}

function closeSettings() {
    hideAllPanels();
}

// =====================================================
// THEME
// =====================================================

function toggleTheme() {

    const currentTheme =
        document.documentElement.getAttribute("data-theme");

    const newTheme = currentTheme === "dark"
        ? "light"
        : "dark";

    document.documentElement.setAttribute(
        "data-theme",
        newTheme
    );

    localStorage.setItem("theme", newTheme);
}

function loadTheme() {

    const theme = localStorage.getItem("theme") || "light";

    document.documentElement.setAttribute(
        "data-theme",
        theme
    );
}

// =====================================================
// PDF EXPORT
// =====================================================

function exportChatAsPDF() {

    const chat = getCurrentChat();

    if (!chat || !chat.messages.length) {
        alert("No chat messages to export.");
        return;
    }

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
        alert("Please allow pop-ups to export PDF.");
        return;
    }

    const messages = chat.messages.map(message => {

        const sender = message.sender === "user"
            ? "You"
            : "AI Assistant";

        return `
            <div style="margin-bottom:18px;">
                <strong>${escapeHTML(sender)}</strong>
                <p>${escapeHTML(message.text)}</p>
            </div>
        `;

    }).join("");

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>AI Assistant Chat</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    padding: 30px;
                    line-height: 1.6;
                }
                h1 {
                    color: #333;
                }
                p {
                    white-space: pre-wrap;
                }
            </style>
        </head>
        <body>
            <h1>AI Smart Assistant</h1>
            ${messages}
        </body>
        </html>
    `);

    printWindow.document.close();

    printWindow.onload = () => {
        printWindow.print();
    };
}

// =====================================================
// HTML ESCAPE
// =====================================================

function escapeHTML(value) {

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// =====================================================
// SHOW LOGIN PAGE
// =====================================================

function showAuthPage() {

    document.getElementById("mainApp").hidden = true;
    document.getElementById("learningPage").hidden = true;
    document.getElementById("authPage").hidden = false;

    showAuthForm("login");
}

// =====================================================
// RESTORE LOGIN SESSION
// =====================================================

function restoreSession() {

    const savedToken = localStorage.getItem("authToken");
    const savedUser = localStorage.getItem("authUser");

    if (!savedToken || !savedUser) {
        showAuthPage();
        return;
    }

    try {

        authToken = savedToken;
        currentUser = JSON.parse(savedUser);

        if (!currentUser) {
            throw new Error("Invalid saved user");
        }

        openLearningPage();

    } catch (error) {

        console.error("Session restore error:", error);

        authToken = null;
        currentUser = null;

        localStorage.removeItem("authToken");
        localStorage.removeItem("authUser");

        showAuthPage();
    }
}

// =====================================================
// EVENT LISTENERS
// =====================================================

function initializeEventListeners() {

    document.getElementById("loginForm")
        ?.addEventListener("submit", loginUser);

    document.getElementById("signupForm")
        ?.addEventListener("submit", signupUser);

    document.getElementById("sendBtn")
        ?.addEventListener("click", sendMessage);

    document.getElementById("userInput")
        ?.addEventListener("keydown", event => {

            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
            }
        });

    document.getElementById("imageInput")
        ?.addEventListener("change", previewImage);

    document.getElementById("languageSelect")
        ?.addEventListener("change", saveLanguage);

    document.getElementById("settingsLanguage")
        ?.addEventListener("change", changeSettingsLanguage);
}

// =====================================================
// INITIALIZE APPLICATION
// =====================================================

function initializeApp() {

    initializeEventListeners();

    restoreSession();
}

document.addEventListener(
    "DOMContentLoaded",
    initializeApp
);

// =====================================================
// END OF AI SMART ASSISTANT SCRIPT
// =====================================================