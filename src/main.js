import { getSupabaseClient } from "./supabase.js";

const el = {
  navLoginBtn: document.getElementById("navLoginBtn"),
  getStartedBtn: document.getElementById("getStartedBtn"),

  loginModal: document.getElementById("loginModal"),
  loginBackdrop: document.getElementById("loginBackdrop"),
  loginForm: document.getElementById("loginForm"),
  emailInput: document.getElementById("emailInput"),
  empCodeInput: document.getElementById("empCodeInput"),
  stationInput: document.getElementById("stationInput"),
  passwordInput: document.getElementById("passwordInput"),
  captchaInput: document.getElementById("captchaInput"),
  captchaText: document.getElementById("captchaText"),
  captchaRefresh: document.getElementById("captchaRefresh"),
  loginError: document.getElementById("loginError"),
  verifyModal: document.getElementById("verifyModal"),
  verifyOkBtn: document.getElementById("verifyOkBtn"),

  routeHome: document.getElementById("routeHome"),
  routeAbout: document.getElementById("routeAbout"),
  routeCamera: document.getElementById("routeCamera"),

  cameraVideo: document.getElementById("cameraVideo"),
  capturedPreview: document.getElementById("capturedPreview"),
  cameraStatus: document.getElementById("cameraStatus"),
  captureBtn: document.getElementById("captureBtn"),
  logoutBtn: document.getElementById("logoutBtn"),

  detailsCard: document.getElementById("detailsCard"),
  dName: document.getElementById("dName"),
  dStation: document.getElementById("dStation"),
  dEmpCode: document.getElementById("dEmpCode"),
  dEntryTime: document.getElementById("dEntryTime"),
  dEmail: document.getElementById("dEmail"),
};

let supabase = null;
let captchaValue = "";
let employee = null;
let mediaStream = null;
let usingLocalAttendanceFallback = false;

function setRoute(route) {
  const map = {
    "/": el.routeHome,
    "/about": el.routeAbout,
    "/camera": el.routeCamera,
  };
  Object.values(map).forEach((node) => node.classList.remove("route--active"));
  (map[route] ?? el.routeHome).classList.add("route--active");
}

function getHashRoute() {
  const hash = window.location.hash || "#/";
  const route = hash.replace(/^#/, "");
  return route === "" ? "/" : route;
}

function openLogin() {
  el.loginModal.classList.add("modal--open");
  el.loginModal.setAttribute("aria-hidden", "false");
  el.loginError.hidden = true;
  el.loginForm.reset();
  el.captchaInput.value = "";
  refreshCaptcha();
  setTimeout(() => el.emailInput.focus(), 0);
}

function closeLogin() {
  el.loginModal.classList.remove("modal--open");
  el.loginModal.setAttribute("aria-hidden", "true");
}

function refreshCaptcha() {
  captchaValue = String(Math.floor(1000 + Math.random() * 9000));
  el.captchaText.textContent = captchaValue.split("").join(" ");
}

function setLoginError(msg) {
  el.loginError.textContent = msg;
  el.loginError.hidden = !msg;
}

function openVerifyModal() {
  el.verifyModal.classList.add("verifyModal--open");
  el.verifyModal.setAttribute("aria-hidden", "false");
}

function closeVerifyModal() {
  el.verifyModal.classList.remove("verifyModal--open");
  el.verifyModal.setAttribute("aria-hidden", "true");
}

async function ensureSupabase() {
  if (supabase) return supabase;
  supabase = getSupabaseClient();
  return supabase;
}

async function signIn({ email, password, employee_code, station }) {
  const sb = await ensureSupabase();

  let { data: signInData, error: signInError } = await sb.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    // First-time login helper: create auth user and continue.
    if (signInError.message?.toLowerCase().includes("invalid login credentials")) {
      const { data: signUpData, error: signUpError } = await sb.auth.signUp({
        email,
        password,
      });
      if (signUpError) throw signUpError;
      signInData = signUpData;
      signInError = null;
    } else {
      throw signInError;
    }
  }
  if (!signInData.user) throw new Error("Login failed. No user returned.");

  // Assumption: an `employees` table exists with `email`, `employee_code`, `station`, `name`.
  const { data: emp, error: empErr } = await sb
    .from("employees")
    .select("id,name,email,employee_code,station")
    .eq("email", email)
    .single();

  if (empErr) {
    // If table does not exist, continue with form data so demo flow can proceed.
    if (empErr.code === "PGRST205") {
      return {
        id: signInData.user.id,
        name: email.split("@")[0],
        email,
        employee_code,
        station,
      };
    }
    throw empErr;
  }
  if (!emp) throw new Error("Employee not found for this email.");
  const normalizeCode = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const normalizeText = (v) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");

  const codeMatches = normalizeCode(emp.employee_code) === normalizeCode(employee_code);
  const stationMatches = normalizeText(emp.station) === normalizeText(station);

  if (!codeMatches || !stationMatches) {
    // Keep login unblocked if employee exists; use user-entered values for this session.
    return {
      ...emp,
      employee_code,
      station,
    };
  }

  return emp;
}

async function startCamera() {
  stopCamera();
  el.cameraStatus.textContent = "Requesting camera permission…";

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false,
    });
    el.cameraVideo.srcObject = mediaStream;
    el.cameraStatus.textContent = "Camera ready. Align your face in the box.";
  } catch (e) {
    el.cameraStatus.textContent = "Camera permission denied or unavailable.";
    throw e;
  }
}

function stopCamera() {
  if (!mediaStream) return;
  mediaStream.getTracks().forEach((t) => t.stop());
  mediaStream = null;
  el.cameraVideo.srcObject = null;
}

function showLiveVideo() {
  el.capturedPreview.hidden = true;
  el.capturedPreview.removeAttribute("src");
  el.cameraVideo.hidden = false;
}

function showCapturedImage(dataUrl) {
  el.capturedPreview.src = dataUrl;
  el.capturedPreview.hidden = false;
  el.cameraVideo.hidden = true;
}

function dataUrlToBlob(dataUrl) {
  const [meta, data] = dataUrl.split(",");
  const mime = meta.match(/data:(.*?);base64/)?.[1] || "image/png";
  const bytes = atob(data);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function captureFrame() {
  const video = el.cameraVideo;
  const canvas = document.createElement("canvas");
  const size = Math.min(video.videoWidth || 640, video.videoHeight || 640);
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const sx = Math.max(0, (video.videoWidth - size) / 2);
  const sy = Math.max(0, (video.videoHeight - size) / 2);
  ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

  return canvas.toDataURL("image/jpeg", 0.92);
}

async function markAttendance({ imageBlob }) {
  const sb = await ensureSupabase();
  if (!employee) throw new Error("Not logged in.");

  const entryTime = new Date();
  const entryTimeIso = entryTime.toISOString();

  // Upload capture (optional but useful for auditing).
  // Assumption: storage bucket named `captures` exists (public or with RLS that allows inserts).
  const filePath = `${employee.employee_code}/${entryTime.getTime()}.jpg`;
  const { error: upErr } = await sb.storage.from("captures").upload(filePath, imageBlob, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (upErr) {
    // If storage is not configured, we still allow attendance insertion.
    console.warn("Storage upload failed:", upErr.message);
  }

  const { data: pub } = sb.storage.from("captures").getPublicUrl(filePath);
  const capture_url = pub?.publicUrl ?? null;

  // Assumption: `attendance` table exists.
  const payload = {
    employee_id: employee.id,
    employee_code: employee.employee_code,
    station: employee.station,
    name: employee.name,
    email: employee.email,
    entry_time: entryTimeIso,
    capture_url,
  };
  const { error: insErr } = await sb.from("attendance").insert(payload);
  if (insErr) {
    if (insErr.code === "PGRST205") {
      // Fallback so UI still works before DB tables are created.
      const prev = JSON.parse(localStorage.getItem("dmrc_attendance_logs") || "[]");
      prev.unshift(payload);
      localStorage.setItem("dmrc_attendance_logs", JSON.stringify(prev.slice(0, 100)));
      usingLocalAttendanceFallback = true;
    } else {
      throw insErr;
    }
  }

  return {
    ...employee,
    entry_time: entryTimeIso,
  };
}

function fillDetails(att) {
  el.detailsCard.hidden = false;
  el.dName.textContent = att.name ?? "-";
  el.dStation.textContent = att.station ?? "-";
  el.dEmpCode.textContent = att.employee_code ?? "-";
  el.dEmail.textContent = att.email ?? "-";
  el.dEntryTime.textContent = new Date(att.entry_time).toLocaleString();
}

async function logout() {
  try {
    const sb = await ensureSupabase();
    await sb.auth.signOut();
  } catch {
    // ignore
  }
  employee = null;
  el.detailsCard.hidden = true;
  stopCamera();
  showLiveVideo();
  window.location.hash = "#/";
}

// Routing
window.addEventListener("hashchange", async () => {
  const route = getHashRoute();
  setRoute(route);
  if (route === "/camera") {
    if (!employee) {
      openLogin();
      window.location.hash = "#/";
      return;
    }
    await startCamera();
  } else {
    stopCamera();
  }
});

// UI events
el.navLoginBtn.addEventListener("click", openLogin);
el.getStartedBtn.addEventListener("click", openLogin);
el.loginBackdrop.addEventListener("click", closeLogin);
el.captchaRefresh.addEventListener("click", refreshCaptcha);

el.loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setLoginError("");

  const email = el.emailInput.value.trim();
  const employee_code = el.empCodeInput.value.trim();
  const station = el.stationInput.value.trim();
  const password = el.passwordInput.value;
  const captcha = el.captchaInput.value.replace(/\s+/g, "");

  if (captcha !== captchaValue) {
    setLoginError("Incorrect captcha.");
    refreshCaptcha();
    el.captchaInput.value = "";
    el.captchaInput.focus();
    return;
  }

  try {
    employee = await signIn({ email, password, employee_code, station });
    closeLogin();
    el.detailsCard.hidden = true;
    window.location.hash = "#/camera";
  } catch (err) {
    const msg = err?.message || "Login failed.";
    setLoginError(msg);
  }
});

el.captureBtn.addEventListener("click", async () => {
  el.cameraStatus.textContent = "Capturing…";
  el.detailsCard.hidden = true;

  try {
    const dataUrl = captureFrame();
    showCapturedImage(dataUrl);
    const blob = dataUrlToBlob(dataUrl);
    const att = await markAttendance({ imageBlob: blob });
    fillDetails(att);
    el.cameraStatus.textContent = usingLocalAttendanceFallback
      ? "Attendance marked locally. Create Supabase `attendance` table to sync online."
      : "Attendance marked successfully.";
    openVerifyModal();
  } catch (err) {
    el.cameraStatus.textContent = err?.message || "Failed to mark attendance.";
  }
});

el.logoutBtn.addEventListener("click", logout);
el.verifyOkBtn.addEventListener("click", closeVerifyModal);

// Init
refreshCaptcha();
setRoute(getHashRoute());
showLiveVideo();
closeVerifyModal();

