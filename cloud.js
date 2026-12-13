
/* ==========================================
   LITTLE CALENDAR — SUPABASE CLOUD SYSTEM
========================================== */

"use strict";

let cloudUser = null;
let cloudReady = false;
let cloudBusy = false;
let cloudTimer = null;
let introComplete = false;
let cloudGeneration = 0;

// ==========================================
// CLOUD STATUS
// ==========================================

function setCloudStatus(message, connected = false) {

    $("cloudStatus").textContent = message;

    $("cloudStatus").classList.toggle(
        "connected", connected
    );

    $("cloudStatus").classList.toggle(
        "disconnected", !connected
    );
}

function requireSuccess(result) {

    if (result.error) {
        throw result.error;
    }

    return result.data;
}

function cloudError(error) {

    console.error(error);

    setCloudStatus("Sync unavailable");

    notify("Cloud operation failed. Please try again.");
}

// ==========================================
// AUTHENTICATION
// ==========================================

function clearCloudData() {

    plans = [];
    goals = [];
    photos = [];

    if ($("photoDialog").open) {
        $("photoDialog").close();
    }

    if ($("planDialog").open) {
        $("planDialog").close();
    }

    if ($("dayDialog").open) {
        $("dayDialog").close();
    }

    $("planForm").reset();

    resetGoalForm();

    renderPlans();
    renderGoals();
    renderPhotos();
}

function showLogin() {

    cloudGeneration++;
    cloudReady = false;
    cloudUser = null;

    clearInterval(cloudTimer);

    $("app").hidden = true;
    $("loginScreen").hidden = false;

    clearCloudData();

    $("loginPassword").value = "";
}

async function checkMembership() {

    const result = await db.rpc(
        "is_calendar_member"
    );

    return requireSuccess(result) === true;
}

async function openCalendar(user) {

    $("app").hidden = true;
    cloudReady = false;

    const generation = ++cloudGeneration;

    try {

        const allowed = await checkMembership();

        if (generation !== cloudGeneration) return;

        if (!allowed) {

            await db.auth.signOut({
                scope: "local"
            });

            showLogin();

            $("loginError").textContent =
                "This account is not authorized.";

            return;
        }

        cloudUser = user;

        await refreshCloudData(generation);

        if (generation !== cloudGeneration) return;

        cloudReady = true;

        $("loginScreen").hidden = true;
        $("app").hidden = false;

        $("loginPassword").value = "";

        navigate("home");

        setCloudStatus("Cloud connected", true);

        clearInterval(cloudTimer);

        cloudTimer = setInterval(() => {

            if (
                cloudReady &&
                !cloudBusy &&
                !document.hidden
            ) {

                refreshCloudData().catch(cloudError);

            }

        }, 10000);

    } catch (error) {

        showLogin();

        $("loginError").textContent =
            "Could not connect to your calendar. Try again.";

        console.error(error);
    }
}

// ==========================================
// LOGIN FORM
// ==========================================

$("loginForm").addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        $("loginError").textContent = "";

        $("loginButton").disabled = true;
        $("loginButton").textContent = "Signing in...";

        try {

            const result = await db.auth.signInWithPassword({

                email: $("loginEmail").value.trim(),

                password: $("loginPassword").value

            });

            const data = requireSuccess(result);

            await openCalendar(data.user);

        } catch (error) {

            $("loginError").textContent =
                "Sign-in failed. Check your email and password.";

            console.error(error);

        } finally {

            $("loginButton").disabled = false;

            $("loginButton").textContent = "Sign in ✿";
        }
    }
);

// ==========================================
// LOGOUT
// ==========================================

$("logoutButton").addEventListener(
    "click",
    async () => {

        if (!confirm("Sign out of Little Calendar?")) {
            return;
        }

        if (cloudBusy) {

            notify("Please finish the current save first.");

            return;
        }

        const result = await db.auth.signOut({
            scope: "local"
        });

        if (result.error) {

            cloudError(result.error);

            return;
        }

        showLogin();
    }
);

db.auth.onAuthStateChange((event) => {

    if (event === "SIGNED_OUT") {
        showLogin();
    }

});

// ==========================================
// DATABASE LOADERS
// ==========================================

async function loadCloudPlans() {

    const result = await db
        .from("plans")
        .select("*")
        .order("date", { ascending: true });

    return requireSuccess(result).map(plan => ({

        ...plan,

        time: plan.time
            ? plan.time.slice(0, 5)
            : "",

        budget: plan.budget ?? "",

        created: Date.parse(plan.created_at)

    }));
}

async function loadCloudGoals() {

    const result = await db
        .from("goals")
        .select("*")
        .order("created_at", { ascending: true });

    return requireSuccess(result).map(goal => ({

        ...goal,

        date: goal.date || "",

        created: Date.parse(goal.created_at)

    }));
}

// ==========================================
// PHOTO DOWNLOADING
// ==========================================

async function loadCloudPhotos() {

    const result = await db
        .from("memories")
        .select("*")
        .order("created_at", { ascending: false });

    const records = requireSuccess(result);

    const loadedPhotos = await Promise.all(

        records.map(async record => {

            // Reuse previously downloaded photos.

            const existing = photos.find(photo =>

                photo.id === record.id &&
                photo.storage_path === record.storage_path

            );

            let blob = existing?.blob;

            if (!blob) {

                const download = await db.storage
                    .from("memories")
                    .download(record.storage_path);

                if (download.error) {

                    console.error(download.error);

                    return null;
                }

                blob = download.data;
            }

            return {

                id: record.id,

                storage_path: record.storage_path,

                caption: record.caption || "",

                created: Date.parse(record.created_at),

                blob

            };
        })

    );

    return loadedPhotos.filter(Boolean);
}

// ==========================================
// REFRESH ALL CLOUD DATA
// ==========================================

async function refreshCloudData(
    generation = cloudGeneration
) {

    if (!cloudUser || cloudBusy) return;

    cloudBusy = true;

    try {

        const [newPlans, newGoals, newPhotos] =
            await Promise.all([

                loadCloudPlans(),

                loadCloudGoals(),

                loadCloudPhotos()

            ]);

        if (generation !== cloudGeneration) return;

        plans = newPlans;
        goals = newGoals;
        photos = newPhotos;

        renderPlans();
        renderGoals();
        renderPhotos();

        setCloudStatus("Cloud connected", true);

    } finally {

        cloudBusy = false;
    }
}

window.addEventListener("focus", () => {

    if (cloudReady && !cloudBusy) {

        refreshCloudData().catch(cloudError);
    }
});

document.addEventListener(
    "visibilitychange",
    () => {

        if (
            !document.hidden &&
            cloudReady &&
            !cloudBusy
        ) {

            refreshCloudData().catch(cloudError);
        }
    }
);

// ==========================================
// PLAN SAVE FUNCTIONS
// ==========================================

function planPayload(plan) {

    return {

        id: plan.id,

        title: plan.title,

        date: plan.date,

        time: plan.time || null,

        initiator: plan.initiator,

        category: plan.category || "Other",

        location: plan.location || "",

        budget:
            plan.budget === "" ||
            plan.budget == null

                ? null

                : Number(plan.budget),

        notes: plan.notes || "",

        done: Boolean(plan.done)

    };
}

async function saveCloudPlan(plan, existing) {

    const payload = planPayload(plan);

    let result;

    if (existing) {

        result = await db
            .from("plans")
            .update(payload)
            .eq("id", plan.id)
            .select("id")
            .single();

    } else {

        result = await db
            .from("plans")
            .insert(payload)
            .select("id")
            .single();
    }

    requireSuccess(result);
}

// Replace the old local plan save function.

updatePlans = function(nextPlans) {

    if (!cloudReady || cloudBusy) {

        notify("Cloud is busy. Please try again.");

        return false;
    }

    const previous = [...plans];

    const removed = previous.filter(oldPlan =>

        !nextPlans.some(plan => plan.id === oldPlan.id)

    );

    const changed = nextPlans.filter(plan => {

        const old = previous.find(
            item => item.id === plan.id
        );

        return !old ||

            JSON.stringify(planPayload(old)) !==
            JSON.stringify(planPayload(plan));
    });

    cloudBusy = true;

    setCloudStatus("Saving plans...");

    (async () => {

        try {

            for (const plan of changed) {

                await saveCloudPlan(

                    plan,

                    previous.some(
                        item => item.id === plan.id
                    )
                );
            }

            for (const plan of removed) {

                const result = await db
                    .from("plans")
                    .delete()
                    .eq("id", plan.id)
                    .select("id")
                    .single();

                requireSuccess(result);
            }

            plans = await loadCloudPlans();

            renderPlans();

            if ($("planDialog").open) {

                $("planDialog").close();
            }

            notify("Plans synchronized ✿");

            setCloudStatus("Cloud connected", true);

        } catch (error) {

            cloudError(error);

            try {

                plans = await loadCloudPlans();

                renderPlans();

            } catch (refreshError) {

                console.error(refreshError);
            }

        } finally {

            cloudBusy = false;
        }

    })();

    // Existing UI handlers must not report
    // success before Supabase confirms saving.

    return false;
};

// ==========================================
// GOALS CLOUD SAVING
// ==========================================

function goalPayload(goal) {

    return {

        id: goal.id,

        title: goal.title,

        category: goal.category || "Other",

        date: goal.date || null,

        done: Boolean(goal.done)

    };
}

updateGoals = function(nextGoals) {

    if (!cloudReady || cloudBusy) {

        notify("Cloud is busy. Please try again.");

        return false;
    }

    const previous = [...goals];

    const removed = previous.filter(oldGoal =>

        !nextGoals.some(goal => goal.id === oldGoal.id)

    );

    const changed = nextGoals.filter(goal => {

        const old = previous.find(
            item => item.id === goal.id
        );

        return !old ||

            JSON.stringify(goalPayload(old)) !==
            JSON.stringify(goalPayload(goal));

    });

    cloudBusy = true;

    setCloudStatus("Saving goals...");

    (async () => {

        try {

            for (const goal of changed) {

                const exists = previous.some(

                    item => item.id === goal.id

                );

                const payload = goalPayload(goal);

                const result = exists

                    ? await db
                        .from("goals")
                        .update(payload)
                        .eq("id", goal.id)
                        .select("id")
                        .single()

                    : await db
                        .from("goals")
                        .insert(payload)
                        .select("id")
                        .single();

                requireSuccess(result);
            }

            for (const goal of removed) {

                const result = await db
                    .from("goals")
                    .delete()
                    .eq("id", goal.id)
                    .select("id")
                    .single();

                requireSuccess(result);
            }

            goals = await loadCloudGoals();

            renderGoals();

            resetGoalForm();

            notify("Goals synchronized ✿");

            setCloudStatus("Cloud connected", true);

        } catch (error) {

            cloudError(error);

            try {

                goals = await loadCloudGoals();

                renderGoals();

            } catch (refreshError) {

                console.error(refreshError);
            }

        } finally {

            cloudBusy = false;
        }

    })();

    return false;
};

// ==========================================
// CLOUD PHOTO UPLOAD
// ==========================================

// Clone the input to remove the old
// IndexedDB upload event listener.

const oldPhotoInput = $("photoInput");

const newPhotoInput = oldPhotoInput.cloneNode(true);

oldPhotoInput.replaceWith(newPhotoInput);

newPhotoInput.addEventListener(
    "change",
    async event => {

        const files = Array.from(event.target.files);

        if (!cloudReady || cloudBusy) {

            notify("Cloud is busy. Please try again.");

            event.target.value = "";

            return;
        }

        if (!files.length) return;

        cloudBusy = true;

        event.target.disabled = true;

        setCloudStatus("Uploading memories...");

        let added = 0;
        let failed = 0;

        try {

            for (const file of files) {

                let storagePath = null;

                try {

                    if (
                        !file.type.startsWith("image/") ||
                        file.size > 25 * 1024 * 1024
                    ) {

                        throw new Error("Invalid image.");
                    }

                    const blob = await compressImage(file);

                    if (
                        blob.type !== "image/jpeg" ||
                        blob.size > 10 * 1024 * 1024
                    ) {

                        throw new Error(
                            "Image could not be compressed."
                        );
                    }

                    const id = uniqueId();

                    storagePath =
                        cloudUser.id + "/" + id + ".jpg";

                    const upload = await db.storage

                        .from("memories")

                        .upload(storagePath, blob, {

                            contentType: "image/jpeg",

                            upsert: false

                        });

                    requireSuccess(upload);

                    const record = await db

                        .from("memories")

                        .insert({

                            id,

                            storage_path: storagePath,

                            caption: ""

                        })

                        .select("id")

                        .single();

                    requireSuccess(record);

                    added++;

                } catch (error) {

                    console.error(error);

                    failed++;

                    // Clean up a file if its database
                    // record could not be created.

                    if (storagePath) {

                        const lookup = await db
                            .from("memories")
                            .select("id")
                            .eq("storage_path", storagePath)
                            .maybeSingle();

                        if (!lookup.error && !lookup.data) {

                            await db.storage
                                .from("memories")
                                .remove([storagePath]);
                        }
                    }
                }
            }

            photos = await loadCloudPhotos();

            renderPhotos();

            notify(

                added + " photo(s) uploaded." +

                (failed
                    ? " " + failed + " failed."
                    : " ✿")

            );

            setCloudStatus("Cloud connected", true);

        } catch (error) {

            cloudError(error);

        } finally {

            cloudBusy = false;

            event.target.disabled = false;

            event.target.value = "";
        }
    }
);

// ==========================================
// PHOTO CAPTION UPDATE
// ==========================================

editCaption = async function(photo) {

    if (!cloudReady || cloudBusy) return;

    const caption = prompt(

        "Write a caption for this memory:",

        photo.caption

    );

    if (caption === null) return;

    cloudBusy = true;

    try {

        const result = await db

            .from("memories")

            .update({

                caption: caption.trim().slice(0, 200)

            })

            .eq("id", photo.id)

            .select("id")

            .single();

        requireSuccess(result);

        photos = await loadCloudPhotos();

        renderPhotos();

        notify("Caption synchronized ✿");

    } catch (error) {

        cloudError(error);

    } finally {

        cloudBusy = false;
    }
};

// ==========================================
// REMOVE CLOUD PHOTO
// ==========================================

removePhoto = async function(photo) {

    if (!cloudReady || cloudBusy) return;

    if (!confirm("Remove this shared memory?")) {
        return;
    }

    cloudBusy = true;

    try {

        const storage = await db.storage

            .from("memories")

            .remove([photo.storage_path]);

        requireSuccess(storage);

        const record = await db

            .from("memories")

            .delete()

            .eq("id", photo.id)

            .select("id")

            .single();

        requireSuccess(record);

        photos = await loadCloudPhotos();

        renderPhotos();

        notify("Memory removed.");

    } catch (error) {

        cloudError(error);

    } finally {

        cloudBusy = false;
    }
};

// ==========================================
// LOADING SCREEN INTEGRATION
// ==========================================

// Preserve the original Kuromi animation.

const originalFinishLoading = finishLoading;

finishLoading = function() {

    originalFinishLoading();

    if (!cloudReady) {

        $("app").hidden = true;
    }

    if (!introComplete) {

        introComplete = true;

        startCloudSession();
    }
};

// Replace the original skip handler.

$("skipLoading").removeEventListener(

    "click",

    originalFinishLoading

);

$("skipLoading").addEventListener(

    "click",

    finishLoading

);

// ==========================================
// START SESSION
// ==========================================

async function startCloudSession() {

    $("app").hidden = true;

    try {

        const result = await db.auth.getSession();

        const data = requireSuccess(result);

        if (data.session) {

            const userResult = await db.auth.getUser();

            const userData = requireSuccess(userResult);

            await openCalendar(userData.user);

        } else {

            showLogin();
        }

    } catch (error) {

        showLogin();

        $("loginError").textContent =
            "Unable to restore your session. Please sign in.";

        console.error(error);
    }
}

// ==========================================
// INITIALIZE
// ==========================================

updateTodayLabel();

$("app").hidden = true;

const storageNote = document.querySelector(
    ".storage-note"
);

if (storageNote) {

    storageNote.textContent =
        "Photos are stored in your private shared calendar.";
}

startLoading();
