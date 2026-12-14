// ============================================================
// Emo-Tion — الحسابات وحفظ النتائج (Supabase)
// ------------------------------------------------------------
// 👇👇 عدّلي القيم الثلاث اللي تحت بس، وباقي الملف جاهز 👇👇
// الخطوات كاملة في ملف README-accounts.md
// ============================================================

// 1) رابط مشروع Supabase (من Settings > API > Project URL)
const SUPABASE_URL = "https://jcnuivyhwcntrnbqftyx.supabase.co";

// 2) المفتاح العام anon public (من Settings > API)
//    آمن إنه يظهر في الموقع طالما Row Level Security مفعّلة (ملف supabase-setup.sql يفعّلها)
const SUPABASE_ANON_KEY = "sb_publishable_xVd6kEbtiykp0FkbYHB1lA_1_XW0Csn";

// 3) رقم واتساب المعلمة بصيغة دولية، أرقام فقط بدون + وبدون مسافات
//    مثال: رقم سعودي يبدأ بـ 966 ثم الرقم بدون الصفر الأول
const TEACHER_WHATSAPP_NUMBER = "966504756260"; // TODO: temporary (Tota's number) - replace with teacher's number when confirmed

// ============================================================

(function () {
    "use strict";

    const configured =
        SUPABASE_URL.indexOf("YOUR_") !== 0 &&
        SUPABASE_ANON_KEY.indexOf("YOUR_") !== 0 &&
        typeof window.supabase !== "undefined";

    const teacherNumberReady = /^\d{8,15}$/.test(TEACHER_WHATSAPP_NUMBER);

    const client = configured
        ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
        : null;

    let currentUser = null;
    let latestQuiz = null;   // { level, scores, created_at }
    let latestWheel = null;  // { color, created_at }

    const COLOR_AR = {
        green: "الأخضر 💚", red: "الأحمر ❤️", pink: "الوردي 🩷",
        blue: "الأزرق 💙", purple: "البنفسجي 💜",
        yellow: "الأصفر 💛", grey: "الرمادي 🩶"
    };

    function $(id) { return document.getElementById(id); }

    function setAuthMessage(text, isError) {
        const el = $("authMessage");
        if (!el) return;
        el.textContent = text || "";
        el.className = "auth-message" + (isError ? " auth-error" : " auth-success");
    }

    function friendlyError(error) {
        const msg = (error && error.message) || "";
        if (/invalid login credentials/i.test(msg)) return "البريد أو كلمة المرور غير صحيحة، حاولي مرة ثانية 💗";
        if (/already registered|already exists/i.test(msg)) return "هذا البريد مسجل من قبل، سجّلي دخولك بدل إنشاء حساب جديد 💗";
        if (/password/i.test(msg) && /6|short|weak/i.test(msg)) return "كلمة المرور قصيرة، خليها 6 أحرف على الأقل 🔐";
        if (/email not confirmed/i.test(msg)) return "لسه ما أكدتِ بريدك، افتحي رسالة التأكيد اللي وصلتك 📩";
        if (/valid email/i.test(msg)) return "تأكدي من كتابة البريد الإلكتروني بشكل صحيح 📩";
        return "صار خطأ بسيط، حاولي مرة ثانية بعد شوي 💗";
    }

    // ---------- التنقل بين الصفحات ----------
    function hideAllPages() {
        ["homePage", "aboutUs", "offersPage", "quizPage", "authPage", "dashboardPage"]
            .forEach(function (id) {
                const el = $(id);
                if (el) el.classList.add("hidden");
            });
    }

    window.showAuth = function () {
        hideAllPages();
        const page = $("authPage");
        if (page) page.classList.remove("hidden");
        const notice = $("authConfigNotice");
        if (!configured && notice) notice.classList.remove("hidden");
        window.scrollTo({ top: 0, behavior: "auto" });
    };

    window.showDashboard = function () {
        if (!currentUser) { window.showAuth(); return; }
        hideAllPages();
        const page = $("dashboardPage");
        if (page) page.classList.remove("hidden");
        window.scrollTo({ top: 0, behavior: "auto" });
        loadDashboard();
    };

    window.switchAuthTab = function (tab) {
        const login = tab === "login";
        $("loginForm").classList.toggle("hidden", !login);
        $("signupForm").classList.toggle("hidden", login);
        $("loginTabBtn").classList.toggle("active", login);
        $("signupTabBtn").classList.toggle("active", !login);
        setAuthMessage("");
    };

    function updateNav() {
        const authBtn = $("navAuthBtn");
        const dashBtn = $("navDashboardBtn");
        if (authBtn) authBtn.classList.toggle("hidden", !!currentUser);
        if (dashBtn) dashBtn.classList.toggle("hidden", !currentUser);
    }

    // ---------- الملف الشخصي ----------
    async function upsertProfile(user, displayName) {
        if (!client || !user) return;
        const name =
            displayName ||
            (user.user_metadata && user.user_metadata.display_name) ||
            "";
        await client.from("profiles").upsert({ id: user.id, display_name: name });
    }

    // ---------- تحميل النتائج المحفوظة ----------
    async function fetchSaved() {
        if (!client || !currentUser) return { quiz: [], wheel: [], profile: null };
        const [profileRes, quizRes, wheelRes] = await Promise.all([
            client.from("profiles").select("display_name").eq("id", currentUser.id).maybeSingle(),
            client.from("quiz_results").select("level, scores, created_at")
                .eq("user_id", currentUser.id).order("created_at", { ascending: false }).limit(10),
            client.from("wheel_results").select("color, created_at")
                .eq("user_id", currentUser.id).order("created_at", { ascending: false }).limit(10)
        ]);
        if (profileRes.error || quizRes.error || wheelRes.error) {
            throw profileRes.error || quizRes.error || wheelRes.error;
        }
        const quiz = quizRes.data || [];
        const wheel = wheelRes.data || [];
        latestQuiz = quiz[0] || null;
        latestWheel = wheel[0] || null;
        return { quiz: quiz, wheel: wheel, profile: profileRes.data || null };
    }

    function formatDate(iso) {
        try {
            return new Date(iso).toLocaleDateString("ar", {
                year: "numeric", month: "long", day: "numeric"
            });
        } catch (e) { return ""; }
    }

    async function loadDashboard() {
        if (!currentUser) return;
        const msg = $("dashMessage");
        if (msg) msg.textContent = "جاري تحميل نتائجك... 🌸";
        try {
            const data = await fetchSaved();
            const name =
                (data.profile && data.profile.display_name) ||
                (currentUser.user_metadata && currentUser.user_metadata.display_name) ||
                "طالبتنا";
            $("dashName").textContent = name;
            $("dashEmail").textContent = currentUser.email || "";
            $("dashLevel").textContent = latestQuiz
                ? latestQuiz.level + " — " + formatDate(latestQuiz.created_at)
                : "لسه ما سويتِ الاختبار";
            $("dashWheel").textContent = latestWheel
                ? (COLOR_AR[latestWheel.color] || latestWheel.color) + " — " + formatDate(latestWheel.created_at)
                : "لسه ما دوّرتِ العجلة";

            const items = [];
            data.quiz.forEach(function (r) {
                items.push({ at: r.created_at, text: "🎯 اختبار المستوى: " + r.level + " — " + formatDate(r.created_at) });
            });
            data.wheel.forEach(function (r) {
                items.push({ at: r.created_at, text: "🎡 لون العجلة: " + (COLOR_AR[r.color] || r.color) + " — " + formatDate(r.created_at) });
            });
            items.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });

            const list = $("dashHistory");
            list.innerHTML = "";
            if (!items.length) {
                const li = document.createElement("li");
                li.textContent = "ما عندك نتائج محفوظة بعد، ابدئي الاختبار أو دوّري العجلة 💗";
                list.appendChild(li);
            } else {
                items.slice(0, 10).forEach(function (item) {
                    const li = document.createElement("li");
                    li.textContent = item.text;
                    list.appendChild(li);
                });
            }
            if (msg) msg.textContent = "";
        } catch (e) {
            if (msg) msg.textContent = "تعذر تحميل نتائجك، حاولي مرة ثانية 💗";
        }
    }

    // ---------- حفظ نتيجة الاختبار والعجلة ----------
    async function handleQuizResult(level, scores) {
        const status = $("resultSaveStatus");
        if (!configured) {
            if (status) status.textContent = "نتيجتك جاهزة 💗 احفظيها وارسليها للمعلمة في الواتساب.";
            return;
        }
        if (!currentUser) {
            if (status) {
                status.innerHTML = 'سجّلي حسابك عشان تنحفظ نتيجتك وترجعين لها أي وقت 💗 ' +
                    '<button type="button" class="inline-auth-btn" onclick="showAuth()">إنشاء حساب</button>';
            }
            return;
        }
        try {
            const { error } = await client.from("quiz_results").insert({
                user_id: currentUser.id, level: level, scores: scores || {}
            });
            if (error) throw error;
            latestQuiz = { level: level, scores: scores, created_at: new Date().toISOString() };
            if (status) status.textContent = "انحفظت نتيجتك في حسابك ✅ تلقينها في صفحة حسابي 💗";
        } catch (e) {
            if (status) status.textContent = "ما قدرنا نحفظ نتيجتك هالمرة، صوّريها وارسليها للمعلمة 💗";
        }
    }

    async function handleWheelResult(landed) {
        if (!landed) return;
        const color = typeof landed === "string" ? landed : landed.en;
        latestWheel = { color: color, created_at: new Date().toISOString() };
        if (!configured || !currentUser) {
            const el = $("wheelResult");
            if (el && configured) {
                el.innerHTML += ' <button type="button" class="inline-auth-btn" onclick="showAuth()">سجّلي عشان ينحفظ لونك</button>';
            }
            return;
        }
        try {
            const { error } = await client.from("wheel_results").insert({
                user_id: currentUser.id, color: color
            });
            if (error) throw error;
            const el = $("wheelResult");
            if (el) el.textContent += " — وانحفظ في حسابك ✅";
        } catch (e) { /* اللون ظاهر لها على الصفحة على أي حال */ }
    }

    window.EmoAuth = {
        handleQuizResult: handleQuizResult,
        handleWheelResult: handleWheelResult,
        get user() { return currentUser; }
    };

    // ---------- نماذج الدخول والتسجيل ----------
    function bindAuthForms() {
        const loginForm = $("loginForm");
        const signupForm = $("signupForm");

        if (loginForm) loginForm.addEventListener("submit", async function (event) {
            event.preventDefault();
            if (!configured) { setAuthMessage("الحسابات لسه ما تفعّلت من إدارة المنصة 💗", true); return; }
            const btn = $("loginSubmitBtn");
            btn.disabled = true;
            setAuthMessage("جاري تسجيل الدخول... 🌸");
            try {
                const { data, error } = await client.auth.signInWithPassword({
                    email: $("loginEmail").value.trim(),
                    password: $("loginPassword").value
                });
                if (error) throw error;
                currentUser = data.user;
                await upsertProfile(currentUser);
                await fetchSaved();
                updateNav();
                setAuthMessage("أهلاً بعودتك 💗");
                window.showDashboard();
            } catch (e) {
                setAuthMessage(friendlyError(e), true);
            } finally { btn.disabled = false; }
        });

        if (signupForm) signupForm.addEventListener("submit", async function (event) {
            event.preventDefault();
            if (!configured) { setAuthMessage("الحسابات لسه ما تفعّلت من إدارة المنصة 💗", true); return; }
            const btn = $("signupSubmitBtn");
            const name = $("signupName").value.trim();
            btn.disabled = true;
            setAuthMessage("جاري إنشاء حسابك... 🌸");
            try {
                const { data, error } = await client.auth.signUp({
                    email: $("signupEmail").value.trim(),
                    password: $("signupPassword").value,
                    options: { data: { display_name: name } }
                });
                if (error) throw error;
                if (data.session && data.user) {
                    currentUser = data.user;
                    await upsertProfile(currentUser, name);
                    updateNav();
                    setAuthMessage("تم إنشاء حسابك، أهلاً بك 💗");
                    window.showDashboard();
                } else {
                    setAuthMessage("تم إنشاء حسابك 🎉 افتحي بريدك واضغطي رابط التأكيد، وبعدها سجّلي دخولك 📩");
                    window.switchAuthTab("login");
                }
            } catch (e) {
                setAuthMessage(friendlyError(e), true);
            } finally { btn.disabled = false; }
        });

        const signOutBtn = $("signOutBtn");
        if (signOutBtn) signOutBtn.addEventListener("click", async function () {
            if (client) await client.auth.signOut();
            currentUser = null;
            latestQuiz = null;
            latestWheel = null;
            updateNav();
            if (typeof window.showHome === "function") window.showHome();
        });
    }

    // ---------- نموذج التسجيل: حفظ + رسالة واتساب للمعلمة ----------
    function bindBookingForm() {
        const form = $("bookingForm");
        if (!form) return;
        form.addEventListener("submit", async function (event) {
            event.preventDefault();
            const message = $("bookingMessage");
            const name = $("studentName").value.trim();
            const phone = $("studentPhone").value.trim();
            if (phone.replace(/\D/g, "").length < 7) {
                if (message) {
                    message.textContent = "تأكدي من رقم الواتساب وحاولي مرة ثانية 💗";
                    message.style.color = "#c34b88";
                }
                return;
            }
            let level = $("studentLevel").value;
            if ((level === "Unknown" || !level) && latestQuiz) level = latestQuiz.level;

            // 1) رسالة الواتساب للمعلمة (تُفتح مباشرة عشان المتصفح ما يحجبها)
            const lines = [
                "السلام عليكم أستاذة إيمان 💗",
                "أنا " + name + "، أبغى أسجل في منصة Emo-Tion لتعلم الإنجليزية.",
                "رقم الواتساب حقي: " + phone,
                "مستواي: " + (level === "Unknown" ? "لا أعرف مستواي بعد" : level)
            ];
            if (latestQuiz) lines.push("نتيجة اختبار تحديد المستوى: " + latestQuiz.level);
            if (latestWheel) lines.push("لون العجلة اللي وقف عندي: " + (COLOR_AR[latestWheel.color] || latestWheel.color));
            lines.push("بانتظار تفاصيل أول Round مناسب لمستواي ✨");

            let openedWhatsApp = false;
            if (teacherNumberReady) {
                const url = "https://wa.me/" + TEACHER_WHATSAPP_NUMBER +
                    "?text=" + encodeURIComponent(lines.join("\n"));
                openedWhatsApp = !!window.open(url, "_blank");
            }

            // 2) الحفظ في Supabase إذا كانت مسجلة دخول
            let saved = false;
            if (configured && currentUser) {
                try {
                    const { error } = await client.from("bookings").insert({
                        user_id: currentUser.id, name: name, phone: phone, level: level
                    });
                    if (!error) saved = true;
                } catch (e) { /* رسالة الواتساب وصلت على أي حال */ }
            }

            if (!message) return;
            if (!teacherNumberReady) {
                message.textContent = saved
                    ? "انحفظ طلبك في حسابك ✅ وسيتم التواصل معك قريبًا 💗"
                    : "سجّلي حسابك أول عشان ينحفظ طلبك، أو تواصلي معنا في الواتساب من الرابط في الصفحة 💗";
            } else if (openedWhatsApp && saved) {
                message.textContent = "انحفظ طلبك ✅ وفتحنا لك الواتساب، اضغطي إرسال عشان توصل رسالتك للمعلمة 💗";
            } else if (openedWhatsApp && !currentUser) {
                message.textContent = "فتحنا لك الواتساب، اضغطي إرسال عشان توصل رسالتك للمعلمة 💗 وسجّلي حسابك عشان تنحفظ نتيجتك وطلباتك.";
            } else if (openedWhatsApp) {
                message.textContent = "فتحنا لك الواتساب، اضغطي إرسال عشان توصل رسالتك للمعلمة 💗";
            } else {
                message.textContent = "تعذر فتح الواتساب، تأكدي إن النوافذ المنبثقة مسموحة وحاولي مرة ثانية 💗";
            }
            message.style.color = "#c34b88";
        });
    }

    // ---------- استعادة الجلسة عند فتح الصفحة ----------
    async function init() {
        bindAuthForms();
        bindBookingForm();
        updateNav();
        if (!configured) return;
        try {
            const { data } = await client.auth.getSession();
            currentUser = data.session ? data.session.user : null;
            updateNav();
            if (currentUser) {
                await upsertProfile(currentUser);
                await fetchSaved();
            }
        } catch (e) { /* الصفحة تشتغل بدون حساب عادي */ }

        client.auth.onAuthStateChange(function (_event, session) {
            currentUser = session ? session.user : null;
            updateNav();
            if (currentUser) fetchSaved().catch(function () {});
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
