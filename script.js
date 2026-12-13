
// ==========================================
// LITTLE CALENDAR
// KEI & TYRA
// ==========================================

"use strict";

const $ = id => document.getElementById(id);

const STORAGE = {
    plans: "little-calendar-plans",
    goals: "little-calendar-goals"
};

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function element(tag, text = null, className = "") {

    const node = document.createElement(tag);

    if (text !== null) {
        node.textContent = text;
    }

    if (className) {
        node.className = className;
    }

    return node;

}

function button(text, action, className = "secondary") {

    const node = element("button", text, className);

    node.type = "button";
    node.addEventListener("click", action);

    return node;

}

function uniqueId() {

    if (window.crypto && crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return Date.now() + "-" +
        Math.random().toString(36).slice(2);

}

function loadData(key, fallback = []) {

    try {

        const data = JSON.parse(localStorage.getItem(key));

        return Array.isArray(data) ? data : fallback;

    } catch {

        return fallback;

    }

}

function saveData(key, value) {

    try {

        localStorage.setItem(key, JSON.stringify(value));

        return true;

    } catch {

        notify("Unable to save. Browser storage may be full.");

        return false;

    }

}

let toastTimer;

function notify(message) {

    $("toast").textContent = message;

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {

        $("toast").textContent = "";

    }, 3000);

}

// ==========================================
// APPLICATION DATA
// ==========================================

let plans = loadData(STORAGE.plans);
let goals = loadData(STORAGE.goals);

let photos = [];

let currentFilter = "all";
let currentPersonFilter = "all";

let selectedDay = null;

let calendarMonth = new Date();

calendarMonth.setDate(1);
calendarMonth.setHours(0, 0, 0, 0);

let photoUrls = [];

// ==========================================
// LOADING SCREEN
// ==========================================

let loadingTimer;
let loadingFinished = false;

function finishLoading() {

    if (loadingFinished) return;

    loadingFinished = true;

    clearInterval(loadingTimer);

    $("loadingProgress").style.width = "100%";
    $("loadingPercent").textContent = "100%";

    $("loadingMessage").textContent =
        "Everything is ready!";

    $("loader")
        .querySelector('[role="progressbar"]')
        .setAttribute("aria-valuenow", "100");

    $("app").hidden = false;

    $("loader").classList.add("finished");

    try {

        sessionStorage.setItem(
            "little-calendar-intro",
            "seen"
        );

    } catch {

        // Website still works without session storage.

    }

    setTimeout(() => {

        $("loader").hidden = true;

    }, 650);

}

function startLoading() {

    let alreadySeen = false;

    try {

        alreadySeen =
            sessionStorage.getItem(
                "little-calendar-intro"
            ) === "seen";

    } catch {

        alreadySeen = false;

    }

    if (alreadySeen) {

        finishLoading();

        return;

    }

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducedMotion) {

        finishLoading();

        return;

    }

    const start = performance.now();

    const duration = 8000;

    loadingTimer = setInterval(() => {

        const elapsed = performance.now() - start;

        let progress;
        let message;
        let waiting = false;

        // First loading phase.

        if (elapsed < 2000) {

            progress = elapsed / 2000 * 35;

            message = "Loading little things...";

        }

        // Pause at 35%.

        else if (elapsed < 3500) {

            progress = 35;

            message = "Hold on a little longer...";

            waiting = true;

        }

        // Continue loading.

        else if (elapsed < 5500) {

            progress = 35 +
                ((elapsed - 3500) / 2000) * 37;

            message = "Loading again...";

        }

        // Another little pause.

        else if (elapsed < 6500) {

            progress = 72;

            message = "Wait... almost there!";

            waiting = true;

        }

        // Finish loading.

        else {

            progress = 72 +
                ((elapsed - 6500) / 1500) * 28;

            message = "Sprinkling some magic...";

        }

        progress = Math.min(
            100,
            Math.floor(progress)
        );

        $("loadingProgress").style.width =
            progress + "%";

        $("loadingPercent").textContent =
            progress + "%";

        if ($("loadingMessage").textContent !== message) {

            $("loadingMessage").textContent = message;

        }

        $("loadingMascot")
            .classList.toggle("waiting", waiting);

        $("loader")
            .querySelector('[role="progressbar"]')
            .setAttribute("aria-valuenow", progress);

        if (elapsed >= duration) {

            finishLoading();

        }

    }, 70);

}

$("skipLoading").addEventListener(
    "click",
    finishLoading
);

// ==========================================
// NAVIGATION
// ==========================================

function navigate(page) {

    document.querySelectorAll(".page")
        .forEach(section => {

            section.hidden = section.id !== page;

        });

    document.querySelectorAll(".nav-item")
        .forEach(nav => {

            const active = nav.dataset.page === page;

            nav.classList.toggle("active", active);

            if (active) {

                nav.setAttribute(
                    "aria-current",
                    "page"
                );

            } else {

                nav.removeAttribute("aria-current");

            }

        });

    window.scrollTo({
        top: 0,
        behavior: "instant"
    });

}

document.querySelectorAll("[data-page]")
    .forEach(node => {

        node.addEventListener("click", () => {

            navigate(node.dataset.page);

        });

    });

// ==========================================
// DATE HELPERS
// ==========================================

function dateKey(date = new Date()) {

    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;

}

function planDate(plan) {

    return new Date(
        plan.date + "T" +
        (plan.time || "00:00")
    );

}

function formatDate(date, long = false) {

    return date.toLocaleDateString("en-US", {

        month: long ? "long" : "short",
        day: "numeric",
        year: "numeric"

    });

}

function formatDateKey(key) {

    return formatDate(
        new Date(key + "T00:00"),
        true
    );

}

function formatTime(date) {

    return date.toLocaleTimeString("en-US", {

        hour: "numeric",
        minute: "2-digit"

    });

}

function sortedPlans() {

    return [...plans].sort((a, b) => {

        return planDate(a) - planDate(b);

    });

}

function isUpcoming(plan) {

    if (plan.done) return false;

    if (!plan.time) {

        return plan.date >= dateKey();

    }

    return planDate(plan).getTime() >= Date.now();

}

function upcomingPlans() {

    return sortedPlans().filter(isUpcoming);

}

// ==========================================
// EMPTY STATES
// ==========================================

function emptyState(title, description = "") {

    const card = element(
        "div",
        null,
        "empty-state"
    );

    const mascot = element("img");

    mascot.src = "assets/kuromi-sleeping.png";
    mascot.alt = "";
    mascot.loading = "lazy";

    mascot.onerror = () => {

        mascot.replaceWith(
            element("span", "✿", "empty-flower")
        );

    };

    card.append(
        mascot,
        element("strong", title)
    );

    if (description) {

        card.append(
            element("p", description)
        );

    }

    return card;

}

// ==========================================
// INITIATOR LABELS
// ==========================================

function personClass(person) {

    if (person === "Kei") return "kei";

    if (person === "Tyra") return "tyra";

    return "unknown";

}

function createInitiatorTag(plan) {

    const person = plan.initiator;

    return element(

        "span",

        person === "Kei" || person === "Tyra"
            ? "✿ Initiated by " + person
            : "Initiator unassigned",

        "initiator-tag " + personClass(person)

    );

}

// ==========================================
// PLAN MANAGEMENT
// ==========================================

function updatePlans(nextPlans) {

    if (!saveData(STORAGE.plans, nextPlans)) {

        return false;

    }

    plans = nextPlans;

    renderPlans();

    return true;

}

function createPlanCard(plan) {

    const card = element(
        "article",
        null,
        "plan-card"
    );

    const date = planDate(plan);

    const chip = element(
        "div",
        null,
        "date-chip " + personClass(plan.initiator)
    );

    chip.append(

        element(
            "small",
            date.toLocaleDateString("en-US", {
                month: "short"
            })
        ),

        element("strong", date.getDate())

    );

    const details = element(
        "div",
        null,
        "plan-details"
    );

    details.append(

        element(
            "span",
            plan.category || "Other",
            "category-tag"
        ),

        element(
            "strong",
            plan.title,
            plan.done ? "completed-text" : ""
        ),

        element(
            "p",
            formatDate(date) +
            (plan.time
                ? " · " + formatTime(date)
                : " · Time undecided")
        ),

        createInitiatorTag(plan)

    );

    if (plan.location) {

        details.append(
            element("p", "Location: " + plan.location)
        );

    }

    if (
        plan.budget !== "" &&
        plan.budget !== undefined &&
        plan.budget !== null
    ) {

        details.append(

            element(
                "p",
                "Budget: " +
                Number(plan.budget).toLocaleString(
                    "en-PH",
                    {
                        style: "currency",
                        currency: "PHP"
                    }
                )
            )

        );

    }

    if (plan.notes) {

        details.append(
            element("p", plan.notes)
        );

    }

    if (plan.done) {

        details.append(
            element("p", "✓ Completed")
        );

    }

    const actions = element(
        "div",
        null,
        "actions"
    );

    actions.append(

        button("Edit", () => {

            openPlanEditor(plan);

        }),

        button(
            plan.done ? "Undo" : "Complete",
            () => {

                const success = updatePlans(

                    plans.map(item => {

                        if (item.id !== plan.id) {
                            return item;
                        }

                        return {
                            ...item,
                            done: !item.done
                        };

                    })

                );

                if (success) {

                    notify(
                        plan.done
                            ? "Plan marked incomplete."
                            : "Plan completed ✿"
                    );

                }

            }
        ),

        button(
            "Remove",
            () => removePlan(plan.id),
            "remove-button"
        )

    );

    details.append(actions);

    card.append(chip, details);

    return card;

}

// ==========================================
// RENDER PLANS
// ==========================================

function renderPlans() {

    const allRoot = $("allPlans");

    const upcomingRoot = $("upcomingPlans");

    allRoot.replaceChildren();
    upcomingRoot.replaceChildren();

    let filtered = sortedPlans();

    if (currentFilter === "upcoming") {

        filtered = filtered.filter(isUpcoming);

    }

    if (currentFilter === "completed") {

        filtered = filtered.filter(plan => plan.done);

    }

    if (currentPersonFilter === "unknown") {

        filtered = filtered.filter(plan => {

            return !["Kei", "Tyra"].includes(
                plan.initiator
            );

        });

    } else if (currentPersonFilter !== "all") {

        filtered = filtered.filter(plan => {

            return plan.initiator === currentPersonFilter;

        });

    }

    filtered.forEach(plan => {

        allRoot.append(createPlanCard(plan));

    });

    if (!filtered.length) {

        allRoot.append(

            emptyState(
                "No plans found",
                "Add a plan or try another filter."
            )

        );

    }

    const upcoming = upcomingPlans();

    upcoming.slice(0, 3).forEach(plan => {

        upcomingRoot.append(createPlanCard(plan));

    });

    if (!upcoming.length) {

        upcomingRoot.append(

            emptyState(
                "Nothing planned yet",
                "New adventures will appear here."
            )

        );

    }

    $("planCount").textContent =
        plans.filter(plan => !plan.done).length;

    renderCalendar();

    updateCountdown();

    if ($("dayDialog").open && selectedDay) {

        renderSelectedDay();

    }

}

// ==========================================
// ADD / EDIT PLAN
// ==========================================

function openPlanEditor(
    plan = null,
    day = dateKey()
) {

    if ($("dayDialog").open) {

        $("dayDialog").close();

    }

    $("planForm").reset();

    $("planId").value = plan?.id || "";

    $("dialogTitle").textContent =
        plan ? "Edit plan ✿" : "New plan ✿";

    $("planTitle").value = plan?.title || "";

    $("planDate").value = plan?.date || day;

    $("planTime").value = plan?.time || "";

    $("planCategory").value =
        plan?.category || "Hangout";

    $("planLocation").value =
        plan?.location || "";

    $("planBudget").value =
        plan?.budget ?? "";

    $("planNotes").value =
        plan?.notes || "";

    document.querySelectorAll(
        'input[name="initiator"]'
    ).forEach(input => {

        input.checked =
            input.value === plan?.initiator;

    });

    $("removeCurrentPlan").hidden = !plan;

    if (!$("planDialog").open) {

        $("planDialog").showModal();

    }

}

document.querySelectorAll("[data-add-plan]")
    .forEach(node => {

        node.addEventListener("click", () => {

            openPlanEditor();

        });

    });

$("closePlan").addEventListener("click", () => {

    $("planDialog").close();

});

$("planForm").addEventListener("submit", event => {

    event.preventDefault();

    const selectedPerson = document.querySelector(
        'input[name="initiator"]:checked'
    );

    if (!selectedPerson) {

        notify("Please choose Kei or Tyra.");

        return;

    }

    const title = $("planTitle").value.trim();

    if (!title) {

        notify("Please enter a plan name.");

        return;

    }

    const id = $("planId").value || uniqueId();

    const oldPlan = plans.find(plan => plan.id === id);

    const plan = {

        id,

        title,

        date: $("planDate").value,

        time: $("planTime").value,

        initiator: selectedPerson.value,

        category: $("planCategory").value,

        location: $("planLocation").value.trim(),

        budget: $("planBudget").value,

        notes: $("planNotes").value.trim(),

        done: oldPlan?.done || false,

        created: oldPlan?.created || Date.now(),

        updated: Date.now()

    };

    const nextPlans = [

        ...plans.filter(item => item.id !== id),

        plan

    ];

    if (updatePlans(nextPlans)) {

        calendarMonth = new Date(
            plan.date + "T00:00"
        );

        calendarMonth.setDate(1);

        $("planDialog").close();

        renderCalendar();

        notify(
            oldPlan
                ? "Plan updated ✿"
                : "Plan added by " + plan.initiator + " ✿"
        );

    }

});

// ==========================================
// REMOVE PLAN
// ==========================================

function removePlan(id) {

    const plan = plans.find(item => item.id === id);

    if (!plan) return;

    const confirmed = confirm(

        `Remove "${plan.title}" from the calendar?`

    );

    if (!confirmed) return;

    const nextPlans = plans.filter(

        item => item.id !== id

    );

    if (updatePlans(nextPlans)) {

        if ($("planDialog").open) {

            $("planDialog").close();

        }

        notify("Plan removed from the calendar.");

    }

}

$("removeCurrentPlan").addEventListener(

    "click",

    () => {

        removePlan($("planId").value);

    }

);

// ==========================================
// PLAN FILTERS
// ==========================================

document.querySelectorAll("[data-filter]")
    .forEach(node => {

        node.addEventListener("click", () => {

            currentFilter = node.dataset.filter;

            document.querySelectorAll("[data-filter]")
                .forEach(filter => {

                    filter.classList.toggle(
                        "active",
                        filter === node
                    );

                });

            renderPlans();

        });

    });

$("personFilter").addEventListener("change", event => {

    currentPersonFilter = event.target.value;

    renderPlans();

});

// ==========================================
// INTERACTIVE CALENDAR
// ==========================================

function renderCalendar() {

    const root = $("calendar");

    root.replaceChildren();

    $("calendarMonth").textContent =

        calendarMonth.toLocaleDateString(

            "en-US",

            {
                month: "long",
                year: "numeric"
            }

        );

    const weekdays = [

        "S", "M", "T", "W", "T", "F", "S"

    ];

    weekdays.forEach(day => {

        root.append(

            element("span", day, "weekday")

        );

    });

    const firstDay = calendarMonth.getDay();

    for (let i = 0; i < firstDay; i++) {

        root.append(element("span"));

    }

    const year = calendarMonth.getFullYear();

    const month = calendarMonth.getMonth();

    const totalDays = new Date(

        year,
        month + 1,
        0

    ).getDate();

    for (let day = 1; day <= totalDays; day++) {

        const date = new Date(
            year,
            month,
            day
        );

        const key = dateKey(date);

        const matches = plans.filter(plan => {

            return plan.date === key;

        });

        const dayButton = button(

            String(day),

            () => openSelectedDay(key),

            "calendar-day"

        );

        const hasKei = matches.some(plan => {

            return plan.initiator === "Kei";

        });

        const hasTyra = matches.some(plan => {

            return plan.initiator === "Tyra";

        });

        if (hasKei && hasTyra) {

            dayButton.classList.add("marked-both");

        } else if (hasKei) {

            dayButton.classList.add("marked-kei");

        } else if (hasTyra) {

            dayButton.classList.add("marked-tyra");

        } else if (matches.length) {

            dayButton.classList.add("marked-unknown");

        }

        if (key === dateKey()) {

            dayButton.classList.add("today");

        }

        if (matches.length) {

            dayButton.append(

                element(
                    "span",
                    matches.length + " plan" +
                        (matches.length === 1 ? "" : "s"),
                    "day-count"
                )

            );

        }

        dayButton.setAttribute(

            "aria-label",

            formatDateKey(key) +
            ", " +
            matches.length +
            " plans" +
            (hasKei ? ", Kei" : "") +
            (hasTyra ? ", Tyra" : "")

        );

        root.append(dayButton);

    }

}

$("previousMonth").addEventListener("click", () => {

    calendarMonth.setMonth(
        calendarMonth.getMonth() - 1
    );

    renderCalendar();

});

$("nextMonth").addEventListener("click", () => {

    calendarMonth.setMonth(
        calendarMonth.getMonth() + 1
    );

    renderCalendar();

});

// ==========================================
// SELECTED DAY PLANS
// ==========================================

function openSelectedDay(key) {

    selectedDay = key;

    renderSelectedDay();

    if (!$("dayDialog").open) {

        $("dayDialog").showModal();

    }

}

function renderSelectedDay() {

    if (!selectedDay) return;

    $("selectedDateTitle").textContent =

        formatDateKey(selectedDay);

    const root = $("selectedDayPlans");

    root.replaceChildren();

    const matches = sortedPlans().filter(plan => {

        return plan.date === selectedDay;

    });

    matches.forEach(plan => {

        root.append(createPlanCard(plan));

    });

    if (!matches.length) {

        root.append(

            emptyState(
                "No plans for this day",
                "You can add something below."
            )

        );

    }

}

$("closeDay").addEventListener("click", () => {

    $("dayDialog").close();

});

$("addSelectedDay").addEventListener("click", () => {

    const day = selectedDay || dateKey();

    $("dayDialog").close();

    openPlanEditor(null, day);

});

// ==========================================
// COUNTDOWN
// ==========================================

let lastUpcomingIds = "";

function updateCountdown() {

    const upcoming = upcomingPlans();

    const next = upcoming[0];

    const root = $("countdown");

    root.replaceChildren();

    $("nextInitiator").replaceChildren();

    if (!next) {

        $("nextTitle").textContent =
            "Nothing planned yet";

        $("nextDetails").textContent =
            "Something exciting awaits.";

        lastUpcomingIds = "";

        return;

    }

    $("nextTitle").textContent = next.title;

    $("nextDetails").textContent =

        formatDate(planDate(next), true) +

        (next.time

            ? " · " + formatTime(planDate(next))

            : " · Time undecided");

    if (next.location) {

        $("nextDetails").textContent +=

            " · " + next.location;

    }

    $("nextInitiator").append(

        createInitiatorTag(next)

    );

    lastUpcomingIds = upcoming.map(plan => plan.id).join(",");

    if (!next.time && next.date === dateKey()) {

        root.append(

            element(
                "span",
                "Scheduled for today — time undecided.",
                "countdown-note"
            )

        );

        return;

    }

    const remaining = Math.max(

        0,

        Math.floor(

            (planDate(next).getTime() - Date.now())
            / 1000

        )

    );

    const days = Math.floor(remaining / 86400);

    const hours = Math.floor(

        (remaining % 86400) / 3600

    );

    const minutes = Math.floor(

        (remaining % 3600) / 60

    );

    const values = [

        [days, "Days"],

        [hours, "Hours"],

        [minutes, "Minutes"]

    ];

    values.forEach(([number, label]) => {

        const box = element(

            "div",
            null,
            "countdown-box"

        );

        box.append(

            element(

                "strong",

                String(number).padStart(2, "0")

            ),

            element("span", label)

        );

        root.append(box);

    });

}

setInterval(() => {

    const ids = upcomingPlans()

        .map(plan => plan.id)

        .join(",");

    if (ids !== lastUpcomingIds) {

        renderPlans();

    } else {

        updateCountdown();

    }

    updateTodayLabel();

}, 1000);

// ==========================================
// FUTURE GOALS
// ==========================================

function updateGoals(nextGoals) {

    if (!saveData(STORAGE.goals, nextGoals)) {

        return false;

    }

    goals = nextGoals;

    renderGoals();

    return true;

}

function renderGoals() {

    const root = $("goalList");

    root.replaceChildren();

    const completed = goals.filter(

        goal => goal.done

    ).length;

    const percentage = goals.length

        ? Math.round(
            completed / goals.length * 100
        )

        : 0;

    $("goalCount").textContent = goals.length;

    $("completedGoals").textContent =

        `${completed}/${goals.length} completed`;

    $("goalPercentage").textContent =

        percentage + "%";

    $("goalProgress").style.width =

        percentage + "%";

    $("goalSummary").textContent =

        goals.length

            ? `${completed} of ${goals.length} goals achieved.`

            : "No goals added yet.";

    goals.forEach(goal => {

        const card = element(

            "article",
            null,
            "goal-item"

        );

        const checkbox = element("input");

        checkbox.type = "checkbox";

        checkbox.checked = goal.done;

        checkbox.setAttribute(

            "aria-label",

            "Complete goal: " + goal.title

        );

        checkbox.addEventListener("change", () => {

            const success = updateGoals(

                goals.map(item => {

                    if (item.id !== goal.id) {

                        return item;

                    }

                    return {

                        ...item,

                        done: checkbox.checked

                    };

                })

            );

            if (!success) {

                checkbox.checked = goal.done;

            }

        });

        const details = element(

            "div",
            null,
            "goal-details"

        );

        details.append(

            element(

                "strong",

                goal.title,

                goal.done ? "completed-text" : ""

            ),

            element(

                "p",

                goal.category || "Other"

            )

        );

        if (goal.date) {

            details.append(

                element(

                    "p",

                    "Target: " + formatDateKey(goal.date)

                )

            );

        }

        const actions = element(

            "div",
            null,
            "actions"

        );

        actions.append(

            button("Edit", () => {

                editGoal(goal);

            }),

            button(

                "Remove",

                () => {

                    if (!confirm("Remove this goal?")) {

                        return;

                    }

                    const success = updateGoals(

                        goals.filter(item => {

                            return item.id !== goal.id;

                        })

                    );

                    if (success) {

                        if ($("goalId").value === goal.id) {

                            resetGoalForm();

                        }

                        notify("Goal removed.");

                    }

                },

                "remove-button"

            )

        );

        details.append(actions);

        card.append(checkbox, details);

        root.append(card);

    });

    if (!goals.length) {

        root.append(

            emptyState(

                "No goals yet",

                "Add something to look forward to."

            )

        );

    }

}

function resetGoalForm() {

    $("goalForm").reset();

    $("goalId").value = "";

    $("goalFormTitle").textContent =

        "Add a future goal";

    $("saveGoalButton").textContent =

        "+ Add goal";

    $("cancelGoalEdit").hidden = true;

}

function editGoal(goal) {

    $("goalId").value = goal.id;

    $("goalName").value = goal.title;

    $("goalCategory").value = goal.category;

    $("goalDate").value = goal.date || "";

    $("goalFormTitle").textContent = "Edit goal";

    $("saveGoalButton").textContent = "Save changes";

    $("cancelGoalEdit").hidden = false;

    $("goalForm").scrollIntoView({

        behavior: "smooth",

        block: "center"

    });

}

$("cancelGoalEdit").addEventListener(

    "click",

    resetGoalForm

);

$("goalForm").addEventListener("submit", event => {

    event.preventDefault();

    const title = $("goalName").value.trim();

    if (!title) {

        notify("Please enter a goal.");

        return;

    }

    const id = $("goalId").value || uniqueId();

    const previous = goals.find(goal => goal.id === id);

    const goal = {

        id,

        title,

        category: $("goalCategory").value,

        date: $("goalDate").value,

        done: previous?.done || false,

        created: previous?.created || Date.now()

    };

    const nextGoals = [

        ...goals.filter(item => item.id !== id),

        goal

    ];

    if (updateGoals(nextGoals)) {

        resetGoalForm();

        notify(

            previous

                ? "Goal updated ✿"

                : "New goal added ✿"

        );

    }

});

// ==========================================
// INDEXEDDB PHOTO STORAGE
// ==========================================

let databasePromise;

function getDatabase() {

    if (databasePromise) {

        return databasePromise;

    }

    databasePromise = new Promise((resolve, reject) => {

        const request = indexedDB.open(

            "little-calendar-memories",

            1

        );

        request.onupgradeneeded = () => {

            const database = request.result;

            if (!database.objectStoreNames.contains("photos")) {

                database.createObjectStore(

                    "photos",

                    { keyPath: "id" }

                );

            }

        };

        request.onsuccess = () => {

            resolve(request.result);

        };

        request.onerror = () => {

            reject(request.error);

        };

    });

    return databasePromise;

}

async function databaseOperation(mode, operation) {

    const database = await getDatabase();

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(

            "photos",

            mode

        );

        const store = transaction.objectStore("photos");

        const request = operation(store);

        transaction.oncomplete = () => {

            resolve(request.result);

        };

        transaction.onerror = () => {

            reject(transaction.error);

        };

        transaction.onabort = () => {

            reject(transaction.error);

        };

    });

}

// ==========================================
// IMAGE COMPRESSION
// ==========================================

async function compressImage(file) {

    const url = URL.createObjectURL(file);

    try {

        const image = new Image();

        image.src = url;

        await image.decode();

        const maxSize = 1600;

        const scale = Math.min(

            1,

            maxSize / Math.max(

                image.width,

                image.height

            )

        );

        const canvas = document.createElement("canvas");

        canvas.width = Math.max(

            1,

            Math.round(image.width * scale)

        );

        canvas.height = Math.max(

            1,

            Math.round(image.height * scale)

        );

        const context = canvas.getContext("2d");

        if (!context) {

            throw new Error("Canvas unavailable.");

        }

        context.fillStyle = "#ffffff";

        context.fillRect(

            0,
            0,
            canvas.width,
            canvas.height

        );

        context.drawImage(

            image,

            0,

            0,

            canvas.width,

            canvas.height

        );

        const compressed = await new Promise(resolve => {

            canvas.toBlob(

                resolve,

                "image/jpeg",

                0.85

            );

        });

        return compressed || file;

    } finally {

        URL.revokeObjectURL(url);

    }

}

// ==========================================
// PHOTO UPLOAD
// ==========================================

$("photoInput").addEventListener("change", async event => {

    const files = Array.from(event.target.files);

    if (!files.length) return;

    event.target.disabled = true;

    let added = 0;

    let failed = 0;

    notify("Saving memories...");

    try {

        for (const file of files) {

            if (

                !file.type.startsWith("image/") ||

                file.size > 25 * 1024 * 1024

            ) {

                failed++;

                continue;

            }

            try {

                const blob = await compressImage(file);

                await databaseOperation(

                    "readwrite",

                    store => store.put({

                        id: uniqueId(),

                        blob,

                        caption: "",

                        created: Date.now()

                    })

                );

                added++;

            } catch {

                failed++;

            }

        }

        await refreshPhotos();

        notify(

            `${added} photo(s) saved.` +

            (failed ? ` ${failed} could not be saved.` : " ✿")

        );

    } finally {

        event.target.disabled = false;

        event.target.value = "";

    }

});

// ==========================================
// LOAD PHOTOS
// ==========================================

async function refreshPhotos() {

    try {

        photos = await databaseOperation(

            "readonly",

            store => store.getAll()

        );

        photos.sort((a, b) => {

            return b.created - a.created;

        });

        renderPhotos();

    } catch {

        notify("Photo storage is unavailable.");

    }

}

// ==========================================
// PHOTO GALLERY
// ==========================================

function renderPhotos() {

    photoUrls.forEach(url => {

        URL.revokeObjectURL(url);

    });

    photoUrls = [];

    const galleries = [

        {

            root: $("photoGallery"),

            items: photos,

            editable: true

        },

        {

            root: $("memoryPreview"),

            items: photos.slice(0, 4),

            editable: false

        }

    ];

    galleries.forEach(gallery => {

        gallery.root.replaceChildren();

        if (!gallery.items.length) {

            gallery.root.append(

                emptyState(

                    "No memories yet",

                    "Your photos will appear here."

                )

            );

            return;

        }

        gallery.items.forEach(photo => {

            const card = element(

                "article",

                null,

                "photo-card"

            );

            const url = URL.createObjectURL(photo.blob);

            photoUrls.push(url);

            const image = element("img");

            image.src = url;

            image.alt = photo.caption || "Saved memory";

            image.loading = "lazy";

            const photoButton = button(

                "",

                () => openPhoto(photo),

                "photo-button"

            );

            photoButton.setAttribute(

                "aria-label",

                "View " + (photo.caption || "memory")

            );

            photoButton.append(image);

            card.append(

                photoButton,

                element(

                    "p",

                    photo.caption || "A little memory"

                ),

                element(

                    "span",

                    formatDate(new Date(photo.created)),

                    "photo-date"

                )

            );

            if (gallery.editable) {

                const actions = element(

                    "div",

                    null,

                    "actions"

                );

                actions.append(

                    button("Caption", () => {

                        editCaption(photo);

                    }),

                    button(

                        "Remove",

                        () => removePhoto(photo),

                        "remove-button"

                    )

                );

                card.append(actions);

            }

            gallery.root.append(card);

        });

    });

    $("memoryCount").textContent = photos.length;

    $("photoTotal").textContent =

        `${photos.length} photo${photos.length === 1 ? "" : "s"}`;

}

// ==========================================
// PHOTO VIEWER
// ==========================================

let viewerUrl = null;

function openPhoto(photo) {

    if (viewerUrl) {

        URL.revokeObjectURL(viewerUrl);

    }

    viewerUrl = URL.createObjectURL(photo.blob);

    $("fullPhoto").src = viewerUrl;

    $("fullCaption").textContent =

        photo.caption || "A little memory ✿";

    $("photoDialog").showModal();

}

$("closePhoto").addEventListener("click", () => {

    $("photoDialog").close();

});

$("photoDialog").addEventListener("close", () => {

    $("fullPhoto").removeAttribute("src");

    if (viewerUrl) {

        URL.revokeObjectURL(viewerUrl);

        viewerUrl = null;

    }

});

// ==========================================
// EDIT PHOTO CAPTION
// ==========================================

async function editCaption(photo) {

    const caption = prompt(

        "Write a caption for this memory:",

        photo.caption

    );

    if (caption === null) return;

    try {

        await databaseOperation(

            "readwrite",

            store => store.put({

                ...photo,

                caption: caption.trim().slice(0, 200)

            })

        );

        await refreshPhotos();

        notify("Caption saved ✿");

    } catch {

        notify("Unable to save caption.");

    }

}

// ==========================================
// REMOVE PHOTO
// ==========================================

async function removePhoto(photo) {

    if (!confirm("Remove this photo from Memories?")) {

        return;

    }

    try {

        await databaseOperation(

            "readwrite",

            store => store.delete(photo.id)

        );

        await refreshPhotos();

        notify("Photo removed.");

    } catch {

        notify("Unable to remove photo.");

    }

}

// ==========================================
// TODAY'S DATE
// ==========================================

function updateTodayLabel() {

    $("todayLabel").textContent =

        new Date().toLocaleDateString(

            "en-US",

            {

                weekday: "long",

                month: "long",

                day: "numeric"

            }

        );

}

// ==========================================
// SYNCHRONIZE LOCAL BROWSER TABS
// ==========================================

window.addEventListener("storage", event => {

    if (event.key === STORAGE.plans) {

        plans = loadData(STORAGE.plans);

        renderPlans();

    }

    if (event.key === STORAGE.goals) {

        goals = loadData(STORAGE.goals);

        renderGoals();

    }

});

// ==========================================
// INITIALIZE WEBSITE
// ==========================================

function initialize() {

    updateTodayLabel();

    renderPlans();

    renderGoals();

    refreshPhotos();

    startLoading();

}

initialize();
