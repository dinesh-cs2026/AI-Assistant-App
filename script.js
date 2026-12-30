"use strict";

// =====================================================
// AI SMART ASSISTANT - COMPLETE SCRIPT.JS
// =====================================================

const API_BASE = window.location.origin;

let currentUser = null;
let authToken = localStorage.getItem("authToken") || null;

let selectedImage = null;
let currentChatId = null;
let chatHistory = [];

let recognition = null;
let isListening = false;

let ttsReady = false;

// =====================================================
// LANGUAGE SETTINGS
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
    const language = document.getElementById("languageSelect").value;

    localStorage.setItem("language", language);

    const settingsLanguage = document.getElementById("settingsLanguage");

    if (settingsLanguage) {
        settingsLanguage.value = language;
    }
}

function changeSettingsLanguage() {
    const language = document.getElementById("settingsLanguage").value;

    localStorage.setItem("language", language);

    document.getElementById("languageSelect").value = language;
}

// =====================================================
// API REQUEST HELPER
// =====================================================

async function apiRequest(endpoint, options = {}) {

    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
    }

    try {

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
            throw new Error(data.message || data.error || "Request failed");
        }

        return data;

    } catch (error) {

        console.error("API Error:", error);

        throw error;
    }
}

// =====================================================
// AUTHENTICATION
// =====================================================

function showAuthForm(type) {

    const loginForm = document.getElementById("loginForm");
    const signupForm = document.getElementById("signupForm");

    loginForm.hidden = type !== "login";
    signupForm.hidden = type !== "signup";

    document.getElementById("loginTab").classList.toggle("active", type === "login");
    document.getElementById("signupTab").classList.toggle("active", type === "signup");
}

async function signupUser(event) {

    event.preventDefault();

    const name = document.getElementById("signupName").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;

    const message = document.getElementById("signupMessage");
    const button = document.getElementById("signupBtn");

    if (!name || !email || password.length < 6) {
        message.textContent = "Please enter valid details.";
        return;
    }

    button.disabled = true;
    button.textContent = "Creating Account...";

    try {

        const data = await apiRequest("/signup", {
            method: "POST",
            body: JSON.stringify({
                name,
                email,
                password
            })
        });

        if (!data.token || !data.user) {
            throw new Error("Invalid server response.");
        }

        authToken = data.token;
        currentUser = data.user;

        localStorage.setItem("authToken", authToken);
        localStorage.setItem("authUser", JSON.stringify(currentUser));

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

    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    const message = document.getElementById("loginMessage");
    const button = document.getElementById("loginBtn");

    button.disabled = true;
    button.textContent = "Logging in...";

    try {

        const data = await apiRequest("/login", {
            method: "POST",
            body: JSON.stringify({
                email,
                password
            })
        });

        if (!data.token || !data.user) {
            throw new Error("Invalid login response.");
        }

        authToken = data.token;
        currentUser = data.user;

        localStorage.setItem("authToken", authToken);
        localStorage.setItem("authUser", JSON.stringify(currentUser));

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

    if (confirm("Are you sure you want to logout?")) {

        stopSpeaking();

        authToken = null;
        currentUser = null;

        localStorage.removeItem("authToken");
        localStorage.removeItem("authUser");

        document.getElementById("mainApp").hidden = true;
        document.getElementById("learningPage").hidden = true;
        document.getElementById("authPage").hidden = false;

        document.getElementById("loginForm").reset();

        showAuthForm("login");
    }
}

// =====================================================
// LEARNING SETUP
// =====================================================

function openLearningPage() {

    document.getElementById("authPage").hidden = true;
    document.getElementById("learningPage").hidden = false;
    document.getElementById("mainApp").hidden = true;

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

    document.getElementById("languageSelect").value = language;
    document.getElementById("settingsLanguage").value = language;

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
// CHAT MANAGEMENT
// =====================================================

function getChatStorageKey() {

    if (!currentUser) {
        return "aiChats";
    }

    return `aiChats_${currentUser.id}`;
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

    const newChat = {
        id: currentChatId,
        title: "New Chat",
        messages: [],
        date: new Date().toISOString()
    };

    chatHistory.unshift(newChat);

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

        addMessageToScreen(
            message.text,
            message.sender,
            false
        );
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

        speakButton.title = "Read response aloud";

        speakButton.onclick = () => speakMessage(text);

        messageDiv.appendChild(speakButton);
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
            chat.title = text.substring(0, 35);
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
        logoutUser();
        return;
    }

    const button = document.getElementById("sendBtn");

    const language = getSelectedLanguage();

    button.disabled = true;
    button.textContent = "Sending...";

    input.value = "";

    addMessageToScreen(message || "Please analyse this image.", "user");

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
// IMAGE UPLOAD
// =====================================================

function previewImage(event) {

    const file = event.target.files[0];

    if (!file) return;

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {

        alert("Please select JPG, PNG or WEBP image.");

        event.target.value = "";

        return;
    }

    if (file.size > 5 * 1024 * 1024) {

        alert("Image size must be below 5 MB.");

        event.target.value = "";

        return;
    }

    const reader = new FileReader();

    reader.onload = function (e) {

        selectedImage = e.target.result;

        document.getElementById("imagePreview").src = selectedImage;

        document.getElementById("imagePreviewBox").hidden = false;
    };

    reader.onerror = function () {

        alert("Unable to read image.");
    };

    reader.readAsDataURL(file);
}

function removeImage() {

    selectedImage = null;

    document.getElementById("imageInput").value = "";

    document.getElementById("imagePreview").src = "";

    document.getElementById("imagePreviewBox").hidden = true;
}

// =====================================================
// VOICE INPUT
// =====================================================

function startVoiceInput() {

    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {

        alert("Voice input is not supported on this device.");

        return;
    }

    if (isListening && recognition) {

        recognition.stop();

        return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = getLanguageCode(getSelectedLanguage());

    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = function () {

        isListening = true;

        document.getElementById("userInput").placeholder =
            "Listening...";
    };

    recognition.onresult = function (event) {

        const transcript = event.results[0][0].transcript;

        document.getElementById("userInput").value = transcript;
    };

    recognition.onerror = function (event) {

        console.error("Voice input error:", event.error);
    };

    recognition.onend = function () {

        isListening = false;

        document.getElementById("userInput").placeholder =
            "Type your message...";
    };

    try {

        recognition.start();

    } catch (error) {

        console.error(error);
    }
}

// =====================================================
// VOICE OUTPUT - ANDROID TTS + BROWSER
// =====================================================

function speakMessage(text) {

    if (!text) return;

    const language = getSelectedLanguage();

    const languageCode = getLanguageCode(language);

    // Android native TextToSpeech

    if (window.AndroidTTS) {

        try {

            window.AndroidTTS.speak(
                String(text),
                languageCode
            );

            return;

        } catch (error) {

            console.error("Android TTS Error:", error);
        }
    }

    // Browser TextToSpeech fallback

    if ("speechSynthesis" in window) {

        window.speechSynthesis.cancel();

        const speech = new SpeechSynthesisUtterance(String(text));

        speech.lang = languageCode;

        speech.rate = 1;
        speech.pitch = 1;

        window.speechSynthesis.speak(speech);

    } else {

        alert("Voice output not supported.");
    }
}

function stopSpeaking() {

    if (window.AndroidTTS) {

        try {
            window.AndroidTTS.stop();
        } catch (error) {
            console.error(error);
        }
    }

    if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
    }
}

// =====================================================
// PROFILE
// =====================================================

function loadProfile() {

    const name = currentUser?.name ||
        localStorage.getItem("profileName") ||
        "";

    document.getElementById("profileName").value = name;
}

async function saveProfile() {

    const name = document.getElementById("profileName").value.trim();

    const message = document.getElementById("profileMessage");

    if (!name) {

        message.textContent = "Please enter your name.";

        return;
    }

    try {

        const data = await apiRequest("/profile", {
            method: "PUT",
            body: JSON.stringify({ name })
        });

        if (data.user) {
            currentUser = data.user;
        } else {
            currentUser.name = name;
        }

        localStorage.setItem(
            "authUser",
            JSON.stringify(currentUser)
        );

        localStorage.setItem("profileName", name);

        message.textContent = "Profile updated successfully!";

    } catch (error) {

        message.textContent = error.message;
    }
}

// =====================================================
// SETTINGS NAVIGATION
// =====================================================

function showSettings(page) {

    document.getElementById("welcome").hidden = true;
    document.getElementById("chatBox").hidden = true;

    document.getElementById("settingsPanel").hidden = false;

    document.getElementById("profilePage").hidden = page !== "profile";
    document.getElementById("settingsPage").hidden = page !== "settings";
    document.getElementById("aboutPage").hidden = page !== "about";

    if (page === "profile") {
        loadProfile();
    }
}

function backToChat() {

    document.getElementById("settingsPanel").hidden = true;

    if (currentChatId) {
        openChat(currentChatId);
    } else {
        showWelcome();
    }
}

// =====================================================
// DARK / LIGHT THEME
// =====================================================

function toggleTheme