let currentChatId = null;
let chats = [];
let selectedImage = null;
let currentUser = null;
let recognition = null;

const supportedLanguages = {
    English: "en-US",
    Tamil: "ta-IN",
    Hindi: "hi-IN",
    Telugu: "te-IN",
    Malayalam: "ml-IN",
    Kannada: "kn-IN",
    Bengali: "bn-IN",
    Marathi: "mr-IN",
    Gujarati: "gu-IN",
    Punjabi: "pa-IN",
    Urdu: "ur-PK",
    Spanish: "es-ES",
    French: "fr-FR",
    German: "de-DE",
    Japanese: "ja-JP",
    Chinese: "zh-CN",
    Arabic: "ar-SA",
    Portuguese: "pt-BR",
    Russian: "ru-RU"
};

const chatMessages = document.getElementById("chatMessages");
const userInput = document.getElementById("userInput");

// ================= HELPERS =================

function getToken() {
    return localStorage.getItem("authToken");
}

function getSelectedLanguage() {
    return document.getElementById("languageSelect")?.value || "English";
}

function getLanguageCode(language) {
    return supportedLanguages[language] || "en-US";
}

async function apiRequest(url, options = {}) {
    const headers = {
        ...(options.headers || {})
    };

    if (getToken()) {
        headers.Authorization = "Bearer " + getToken();
    }

    const response = await fetch(url, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || data.message || "Request failed");
    }

    return data;
}

// ================= AUTH PAGE =================

function showAuthForm(type) {
    document.getElementById("loginForm").hidden = type !== "login";
    document.getElementById("signupForm").hidden = type !== "signup";

    document.getElementById("loginTab").classList.toggle("active", type === "login");
    document.getElementById("signupTab").classList.toggle("active", type === "signup");
}

function showAuthPage() {
    document.getElementById("authPage").hidden = false;
    document.getElementById("learningPage").hidden = true;
    document.getElementById("mainApp").hidden = true;
}

// ================= SIGN UP =================

async function signupUser(event) {
    event.preventDefault();

    const name = document.getElementById("signupName").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;

    const message = document.getElementById("signupMessage");
    const button = document.getElementById("signupBtn");

    if (!name || !email || !password) {
        message.textContent = "Please fill all fields.";
        return;
    }

    if (password.length < 8) {
        message.textContent = "Password must contain at least 8 characters.";
        return;
    }

    button.disabled = true;
    message.textContent = "Creating account...";

    try {
        const data = await apiRequest("/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password })
        });

        localStorage.setItem("authToken", data.token);
        localStorage.setItem("authUser", JSON.stringify(data.user));

        currentUser = data.user;

        document.getElementById("signupForm").reset();

        openLearningPage();

    } catch (error) {
        message.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

// ================= LOGIN =================

async function loginUser(event) {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    const message = document.getElementById("loginMessage");
    const button = document.getElementById("loginBtn");

    button.disabled = true;
    message.textContent = "Logging in...";

    try {
        const data = await apiRequest("/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });

        localStorage.setItem("authToken", data.token);
        localStorage.setItem("authUser", JSON.stringify(data.user));

        currentUser = data.user;

        document.getElementById("loginForm").reset();

        openLearningPage();

    } catch (error) {
        message.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

// ================= VERIFY LOGIN =================

async function verifyLogin() {
    if (!getToken()) {
        showAuthPage();
        showAuthForm("login");
        return;
    }

    try {
        const data = await apiRequest("/profile");

        currentUser = data.user;

        localStorage.setItem("authUser", JSON.stringify(data.user));

        if (getLearningData("category") && getLearningData("subject")) {
            openMainApp();
        } else {
            openLearningPage();
        }

    } catch (error) {
        localStorage.removeItem("authToken");
        localStorage.removeItem("authUser");

        currentUser = null;

        showAuthPage();
        showAuthForm("login");
    }
}

// ================= LEARNING PAGE =================

function openLearningPage() {
    document.getElementById("authPage").hidden = true;
    document.getElementById("learningPage").hidden = false;
    document.getElementById("mainApp").hidden = true;

    document.getElementById("learningMessage").textContent = "";

    document.getElementById("learningCategory").value =
        getLearningData("category");

    document.getElementById("learningSubject").value =
        getLearningData("subject");
}

function getLearningData(type) {
    if (!currentUser) return "";

    return localStorage.getItem(
        "learning_" + currentUser.id + "_" + type
    ) || "";
}

function saveLearningSelection() {
    if (!currentUser) return;

    const category = document.getElementById("learningCategory").value;
    const subject = document.getElementById("learningSubject").value;
    const message = document.getElementById("learningMessage");

    if (!category || !subject) {
        message.textContent = "Please select category and subject.";
        return;
    }

    localStorage.setItem(
        "learning_" + currentUser.id + "_category",
        category
    );

    localStorage.setItem(
        "learning_" + currentUser.id + "_subject",
        subject
    );

    openMainApp();
}

// ================= MAIN APP =================

function openMainApp() {
    document.getElementById("authPage").hidden = true;
    document.getElementById("learningPage").hidden = true;
    document.getElementById("mainApp").hidden = false;

    const userName = currentUser?.name || "User";

    const heading = document.querySelector("#welcome h1");

    if (heading) {
        heading.textContent = "Welcome " + userName + " 👋";
    }

    const category = getLearningData("category");
    const subject = getLearningData("subject");

    const subtitle = document.querySelector("#welcome p");

    if (subtitle && category && subject) {
        subtitle.textContent =
            category + " • " + subject + " | Your AI assistant is ready!";
    }

    chats = JSON.parse(
        localStorage.getItem("aiChats_" + currentUser.id) || "[]"
    );

    loadLanguageOptions();
    renderChatHistory();
    backToChat();

    const savedTheme = localStorage.getItem("theme");

    document.body.classList.toggle("dark", savedTheme === "dark");

    updateThemeButton();
}

// ================= LOGOUT =================

function logoutUser() {
    if (!confirm("Are you sure you want to logout?")) return;

    stopSpeaking();

    if (recognition) {
        recognition.stop();
        recognition = null;
    }

    localStorage.removeItem("authToken");
    localStorage.removeItem("authUser");

    currentUser = null;
    chats = [];
    currentChatId = null;

    chatMessages.innerHTML = "";

    showAuthPage();
    showAuthForm("login");
}

// ================= ADD MESSAGE =================

function addMessage(text, sender, imageData = null) {
    const message = document.createElement("div");

    message.className =
        "message " +
        (sender === "user" ? "user-message" : "ai-message");

    const content = document.createElement("div");

    content.className = "message-text";
    content.textContent = text;

    message.appendChild(content);

    if (imageData) {
        const image = document.createElement("img");

        image.src = imageData;
        image.className = "chat-image";
        image.alt = "Uploaded image";

        message.appendChild(image);
    }

    if (sender === "ai") {
        const copyBtn = document.createElement("button");

        copyBtn.textContent = "📋 Copy";

        copyBtn.onclick = async () => {
            try {
                await navigator.clipboard.writeText(text);
                copyBtn.textContent = "Copied!";
            } catch {
                alert("Copy failed.");
            }
        };

        const speakBtn = document.createElement("button");

        speakBtn.textContent = "🔊 Listen";
        speakBtn.onclick = () => speakMessage(text);

        message.appendChild(copyBtn);
        message.appendChild(speakBtn);
    }

    chatMessages.appendChild(message);

    const chatBox = document.getElementById("chatBox");

    chatBox.scrollTop = chatBox.scrollHeight;
}

// ================= SEND MESSAGE =================

async function sendMessage() {
    const message = userInput.value.trim();

    if (!message && !selectedImage) {
        alert("Type a message or upload an image!");
        return;
    }

    if (!currentUser) {
        alert("Please login first.");
        return;
    }

    backToChat();

    document.getElementById("welcome").hidden = true;

    const imageData = selectedImage;
    const language = getSelectedLanguage();

    const userText = message ||
        "Please analyse this image.";

    addMessage(userText, "user", imageData);

    userInput.value = "";

    removeImage();

    const loading = document.createElement("div");

    loading.className = "message ai-message";
    loading.textContent = "🤖 AI is thinking...";

    chatMessages.appendChild(loading);

    try {
        const requestBody = {
            message: userText,
            language
        };

        if (imageData) {
            requestBody.image = imageData;
        }

        const data = await apiRequest(
            imageData ? "/analyze-image" : "/chat",
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(requestBody)
            }
        );

        loading.remove();

        addMessage(data.reply || "No response received.", "ai");

        saveCurrentChat();

    } catch (error) {
        loading.remove();

        addMessage("❌ Error: " + error.message, "ai");

        console.error(error);
    }
}

// ================= IMAGE PREVIEW =================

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
        alert("Image must be smaller than 5 MB.");
        event.target.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = function(event) {
        selectedImage = event.target.result;

        document.getElementById("imagePreview").src = selectedImage;

        document.getElementById("imagePreviewBox").hidden = false;
    };

    reader.readAsDataURL(file);
}

function removeImage() {
    selectedImage = null;

    const input = document.getElementById("imageInput");

    if (input) input.value = "";

    document.getElementById("imagePreview").src = "";

    document.getElementById("imagePreviewBox").hidden = true;
}

// ================= SAMPLE QUESTIONS =================

function askQuestion(question) {
    backToChat();

    userInput.value = question;

    sendMessage();
}

// ================= CLEAR CHAT =================

function clearChat() {
    chatMessages.innerHTML = "";

    currentChatId = null;

    removeImage();

    document.getElementById("welcome").hidden = false;

    renderChatHistory();
}

// ================= SAVE CHAT =================

function saveCurrentChat() {
    if (!currentUser || !chatMessages.innerText.trim()) return;

    const messages = Array.from(
        chatMessages.querySelectorAll(".message")
    ).map(item => ({
        text:
            item.querySelector(".message-text")?.textContent ||
            item.innerText,

        sender: item.classList.contains("user-message")
            ? "user"
            : "ai"
    }));

    if (!currentChatId) {
        currentChatId = Date.now();
    }

    const existing = chats.find(
        chat => chat.id === currentChatId
    );

    if (existing) {
        existing.messages = messages;

        existing.title =
            messages.find(item => item.sender === "user")?.text ||
            "New Chat";

    } else {
        chats.unshift({
            id: currentChatId,

            title:
                messages.find(item => item.sender === "user")?.text ||
                "New Chat",

            messages
        });
    }

    localStorage.setItem(
        "aiChats_" + currentUser.id,
        JSON.stringify(chats)
    );

    renderChatHistory();
}

// ================= CHAT HISTORY =================

function renderChatHistory() {
    const history = document.getElementById("chatHistory");

    if (!history) return;

    history.innerHTML = "";

    chats.forEach(chat => {
        const item = document.createElement("div");

        item.className = "history-item";

        const openBtn = document.createElement("button");

        openBtn.textContent = chat.title.substring(0, 22);

        openBtn.onclick = () => loadChat(chat.id);

        const deleteBtn = document.createElement("button");

        deleteBtn.textContent = "🗑";

        deleteBtn.onclick = () => deleteChat(chat.id);

        item.appendChild(openBtn);
        item.appendChild(deleteBtn);

        history.appendChild(item);
    });
}

function loadChat(id) {
    const chat = chats.find(item => item.id === id);

    if (!chat) return;

    backToChat();

    removeImage();

    chatMessages.innerHTML = "";

    currentChatId = id;

    document.getElementById("welcome").hidden = true;

    chat.messages.forEach(message => {
        addMessage(message.text, message.sender);
    });
}

function deleteChat(id) {
    chats = chats.filter(chat => chat.id !== id);

    localStorage.setItem(
        "aiChats_" + currentUser.id,
        JSON.stringify(chats)
    );

    if (currentChatId === id) {
        clearChat();
    } else {
        renderChatHistory();
    }
}

// ================= SETTINGS =================

function showSettings(page) {
    removeImage();

    document.getElementById("welcome").hidden = true;
    document.getElementById("chatBox").hidden = true;

    document.querySelector(".input-area").hidden = true;
    document.querySelector("footer").hidden = true;

    document.getElementById("settingsPanel").hidden = false;

    ["profilePage", "settingsPage", "aboutPage"].forEach(id => {
        const element = document.getElementById(id);

        if (element) element.hidden = true;
    });

    const pages = {
        profile: "profilePage",
        settings: "settingsPage",
        about: "aboutPage"
    };

    if (pages[page]) {
        document.getElementById(pages[page]).hidden = false;
    }

    const profileName = document.getElementById("profileName");

    if (profileName) {
        profileName.value = currentUser?.name || "";
    }

    const settingsLanguage =
        document.getElementById("settingsLanguage");

    if (settingsLanguage) {
        settingsLanguage.value =
            localStorage.getItem("language") || "English";
    }
}

function backToChat() {
    document.getElementById("settingsPanel").hidden = true;

    document.getElementById("chatBox").hidden = false;

    document.querySelector(".input-area").hidden = false;

    document.querySelector("footer").hidden = false;

    document.getElementById("welcome").hidden =
        chatMessages.innerText.trim() !== "";
}

// ================= UPDATE PROFILE =================

async function saveProfile() {
    const name =
        document.getElementById("profileName").value.trim();

    const message =
        document.getElementById("profileMessage");

    if (!name) {
        alert("Please enter your name.");
        return;
    }

    try {
        const data = await apiRequest("/profile", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ name })
        });

        currentUser = data.user;

        localStorage.setItem(
            "authUser",
            JSON.stringify(currentUser)
        );

        const heading = document.querySelector("#welcome h1");

        if (heading) {
            heading.textContent = "Welcome " + name + " 👋";
        }

        message.textContent = "Profile updated successfully!";

    } catch (error) {
        message.textContent = error.message;
    }
}

// ================= LANGUAGE =================

function loadLanguageOptions() {
    const savedLanguage =
        localStorage.getItem("language") || "English";

    ["languageSelect", "settingsLanguage"].forEach(id => {
        const select = document.getElementById(id);

        if (!select) return;

        select.innerHTML = "";

        Object.keys(supportedLanguages).forEach(language => {
            const option = document.createElement("option");

            option.value = language;
            option.textContent = language;

            select.appendChild(option);
        });

        select.value = savedLanguage;
    });
}

function saveLanguage() {
    const language = getSelectedLanguage();

    localStorage.setItem("language", language);

    const settingsLanguage =
        document.getElementById("settingsLanguage");

    if (settingsLanguage) {
        settingsLanguage.value = language;
    }
}

function changeSettingsLanguage() {
    const language =
        document.getElementById("settingsLanguage").value;

    document.getElementById("languageSelect").value = language;

    localStorage.setItem("language", language);
}

// ================= THEME =================

function updateThemeButton() {
    const button = document.getElementById("themeBtn");

    if (!button) return;

    const dark = document.body.classList.contains("dark");

    button.textContent = dark
        ? "☀️ Light Mode"
        : "🌙 Dark Mode";
}

function toggleTheme() {
    document.body.classList.toggle("dark");

    const dark = document.body.classList.contains("dark");

    localStorage.setItem(
        "theme",
        dark ? "dark" : "light"
    );

    updateThemeButton();
}

// ================= VOICE OUTPUT =================

function speakMessage(text) {
    const language = getSelectedLanguage();

    if (window.AndroidTTS) {
        window.AndroidTTS.speak(String(text));
        return;
    }

    if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();

        const speech = new SpeechSynthesisUtterance(text);

        speech.lang = getLanguageCode(language);

        window.speechSynthesis.speak(speech);

    } else {
        alert("Voice output not supported.");
    }
}

function stopSpeaking() {
    if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
    }

    if (window.AndroidTTS?.stop) {
        window.AndroidTTS.stop();
    }
}

// ================= VO