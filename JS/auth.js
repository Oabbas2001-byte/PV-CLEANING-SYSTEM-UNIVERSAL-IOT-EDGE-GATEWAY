const DEFAULT_USERS = [
  { username: "admin", password: "admin123", name: "Supervisor Admin", role: "admin", site: "Central Control" },
  { username: "user1", password: "1234", name: "Obada Abbas", role: "user", site: "Tafila Array A" }
];

function getUsers() {
  const stored = localStorage.getItem("pv_users");
  if (!stored) {
    localStorage.setItem("pv_users", JSON.stringify(DEFAULT_USERS));
    return DEFAULT_USERS;
  }
  return JSON.parse(stored);
}

function saveUsers(users) {
  localStorage.setItem("pv_users", JSON.stringify(users));
}

function showAlert(msg, isError = true) {
  const alertBox = document.getElementById("authAlert");
  alertBox.className = `mb-4 text-xs font-medium px-3.5 py-2.5 rounded-lg border ${
    isError
      ? "bg-rose-500/15 border-rose-500/40 text-rose-300"
      : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
  }`;
  alertBox.textContent = msg;
  alertBox.classList.remove("hidden");
}

document.addEventListener("DOMContentLoaded", () => {
  const tabLogin = document.getElementById("tabLogin");
  const tabSignup = document.getElementById("tabSignup");
  const loginForm = document.getElementById("loginForm");
  const signupForm = document.getElementById("signupForm");

  tabLogin.addEventListener("click", () => {
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");
    tabLogin.className = "py-2 text-xs font-bold rounded-lg bg-sky-600 text-white transition";
    tabSignup.className = "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
  });

  tabSignup.addEventListener("click", () => {
    signupForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
    tabSignup.className = "py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white transition";
    tabLogin.className = "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
  });

  // Login Handler
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const u = document.getElementById("loginUsername").value.trim().toLowerCase();
    const p = document.getElementById("loginPassword").value.trim();

    const users = getUsers();
    const found = users.find((user) => user.username.toLowerCase() === u && user.password === p);

    if (!found) {
      showAlert("Invalid username or password. Try admin/admin123 or user1/1234.");
      return;
    }

    localStorage.setItem("pv_current_user", JSON.stringify(found));
    if (found.role === "admin") {
      window.location.href = "admin.html";
    } else {
      window.location.href = "users.html";
    }
  });

  // Signup Handler
  signupForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("signupName").value.trim();
    const username = document.getElementById("signupUsername").value.trim().toLowerCase();
    const password = document.getElementById("signupPassword").value.trim();
    const site = document.getElementById("signupSite").value.trim();

    const users = getUsers();
    if (users.some((user) => user.username.toLowerCase() === username)) {
      showAlert("Username already exists. Please choose another one.");
      return;
    }

    const newUser = { username, password, name, role: "user", site };
    users.push(newUser);
    saveUsers(users);
    localStorage.setItem("pv_current_user", JSON.stringify(newUser));

    showAlert("Account created! Redirecting to User Dashboard...", false);
    setTimeout(() => {
      window.location.href = "users.html";
    }, 600);
  });
});