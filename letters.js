
/* ==========================================
   LITTLE CALENDAR — LITTLE LETTERS
========================================== */

(() => {

    "use strict";

    const get = id => document.getElementById(id);

    let letters = [];
    let reads = [];

    let currentTab = "received";
    let currentTheme = "kuromi";

    let memberName = null;
    let memberId = null;

    let activeLetter = null;

    let generation = 0;

    let loading = false;
    let saving = false;
    let opening = false;

    let editorLoading = false;
    let revealTimer = null;

    const themes = [
        "lavender",
        "pink",
        "floral",
        "kuromi",
        "cream"
    ];

    // ======================================
    // HELPERS
    // ======================================

    function make(tag, text, className) {

        const node = document.createElement(tag);

        if (text != null) {
            node.textContent = text;
        }

        if (className) {
            node.className = className;
        }

        return node;
    }

    function action(text, callback, className = "secondary") {

        const node = make(
            "button",
            text,
            className
        );

        node.type = "button";
        node.onclick = callback;

        return node;
    }

    function resultData(result) {

        if (result.error) {
            throw result.error;
        }

        return result.data;
    }

    function authorized() {

        return Boolean(
            cloudReady &&
            cloudUser &&
            memberName &&
            memberId === cloudUser.id
        );
    }

    function sameSession(token) {

        return token === generation &&
            authorized();
    }

    function recipient() {

        return memberName === "Kei"
            ? "Tyra"
            : "Kei";
    }

    function validTheme(theme) {

        return themes.includes(theme)
            ? theme
            : "kuromi";
    }

    function formatDate(value) {

        if (!value) return "";

        return new Date(value).toLocaleDateString(

            "en-US",

            {
                month: "long",
                day: "numeric",
                year: "numeric"
            }
        );
    }

    function formatDateTime(value) {

        return new Date(value).toLocaleString(

            "en-US",

            {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit"
            }
        );
    }

    function localDateTime(value) {

        const date = new Date(value);

        const offset =
            date.getTimezoneOffset() * 60000;

        return new Date(date.getTime() - offset)
            .toISOString()
            .slice(0, 16);
    }

    function isLocked(letter) {

        return Boolean(

            letter.sender_id !== memberId &&

            letter.unlock_at &&

            new Date(letter.unlock_at).getTime()
                > Date.now()
        );
    }

    function isOpened(letter) {

        return reads.some(
            read => read.letter_id === letter.id
        );
    }

    // ======================================
    // SESSION MANAGEMENT
    // ======================================

    function clearLetters() {

        generation++;

        letters = [];
        reads = [];

        memberName = null;
        memberId = null;

        activeLetter = null;

        clearTimeout(revealTimer);

        if (get("letterEditor").open) {
            get("letterEditor").close();
        }

        if (get("letterViewer").open) {
            get("letterViewer").close();
        }

        get("letterForm").reset();

        get("letterId").value = "";
        get("letterFrom").textContent = "";
        get("letterTo").textContent = "";

        get("revealedBody").textContent = "";
        get("revealedTitle").textContent = "";
        get("revealedSignature").textContent = "";

        get("letterReveal").hidden = true;

        get("letterList").replaceChildren();

        get("receivedCount").textContent = "0";
        get("sentCount").textContent = "0";
        get("draftCount").textContent = "0";

        get("letterBadge").hidden = true;

        selectTheme("kuromi");
    }

    async function startLetters() {

        if (!cloudReady || !cloudUser) return;

        if (memberId === cloudUser.id) return;

        const userId = cloudUser.id;
        const token = ++generation;

        memberId = userId;

        try {

            const result = await db.rpc(
                "letter_member_name"
            );

            const name = resultData(result);

            if (
                token !== generation ||
                !cloudReady ||
                cloudUser?.id !== userId
            ) return;

            if (!["Kei", "Tyra"].includes(name)) {

                throw new Error(
                    "Unauthorized calendar member."
                );
            }

            memberName = name;

            await loadLetters();

        } catch (error) {

            console.error(error);

            if (token === generation) {

                clearLetters();

                notify("Unable to connect Little Letters.");
            }
        }
    }

    // ======================================
    // LOAD LETTERS
    // ======================================

    async function loadLetters() {

        if (
            !authorized() ||
            loading ||
            saving
        ) return;

        loading = true;

        const token = generation;

        try {

            const [letterResult, readResult] =
                await Promise.all([

                    db.from("letters")
                        .select("*")
                        .order("created_at", {
                            ascending: false
                        }),

                    db.from("letter_reads")
                        .select("*")

                ]);

            const newLetters =
                resultData(letterResult);

            const newReads =
                resultData(readResult);

            if (!sameSession(token)) return;

            letters = newLetters;
            reads = newReads;

            renderLetters();

        } catch (error) {

            console.error(error);

            if (sameSession(token)) {

                notify("Could not load letters.");
            }

        } finally {

            loading = false;
        }
    }

    // ======================================
    // LETTER TABS
    // ======================================

    document.querySelectorAll("[data-letter-tab]")
        .forEach(tab => {

            tab.addEventListener("click", () => {

                currentTab = tab.dataset.letterTab;

                document.querySelectorAll(
                    "[data-letter-tab]"
                ).forEach(item => {

                    item.classList.toggle(
                        "active",
                        item === tab
                    );
                });

                renderLetters();
            });
        });

    function selectTab(tabName) {

        currentTab = tabName;

        document.querySelectorAll(
            "[data-letter-tab]"
        ).forEach(tab => {

            tab.classList.toggle(

                "active",

                tab.dataset.letterTab === tabName
            );
        });

        renderLetters();
    }

    // ======================================
    // RENDER LETTER COLLECTION
    // ======================================

    function renderLetters() {

        if (!authorized()) return;

        const received = letters.filter(letter =>

            letter.recipient_name === memberName &&
            !letter.is_draft
        );

        const sent = letters.filter(letter =>

            letter.sender_id === memberId &&
            !letter.is_draft
        );

        const drafts = letters.filter(letter =>

            letter.sender_id === memberId &&
            letter.is_draft
        );

        get("receivedCount").textContent =
            received.length;

        get("sentCount").textContent =
            sent.length;

        get("draftCount").textContent =
            drafts.length;

        const unopened = received.filter(letter =>

            !isOpened(letter)

        ).length;

        get("letterBadge").textContent =
            unopened > 99 ? "99+" : unopened;

        get("letterBadge").hidden =
            unopened === 0;

        const root = get("letterList");

        root.replaceChildren();

        const collection =

            currentTab === "received"
                ? received

                : currentTab === "sent"
                    ? sent

                    : drafts;

        if (!collection.length) {

            const empty = make(
                "div",
                null,
                "empty-state"
            );

            const image = make("img");

            image.src =
                "assets/kuromi-sleeping.png";

            image.alt = "";

            image.onerror = () => {

                image.replaceWith(
                    make("span", "✿", "empty-flower")
                );
            };

            empty.append(

                image,

                make("strong", "No letters yet"),

                make(
                    "p",
                    currentTab === "drafts"
                        ? "Unfinished letters will appear here."
                        : "Little letters will appear here."
                )
            );

            root.append(empty);

            return;
        }

        collection.forEach(letter => {

            root.append(createLetterCard(letter));

        });
    }

    // ======================================
    // LETTER CARD
    // ======================================

    function createLetterCard(letter) {

        const own = letter.sender_id === memberId;

        const locked = isLocked(letter);

        const opened = isOpened(letter);

        const card = make(
            "article",
            null,
            "letter-card"
        );

        const thumbnail = make(

            "div",

            null,

            "letter-thumbnail theme-" +
                validTheme(letter.theme)
        );

        thumbnail.append(
            make("div", null, "mini-envelope")
        );

        const details = make(
            "div",
            null,
            "letter-card-details"
        );

        details.append(

            make("strong", letter.title),

            make(

                "p",

                own
                    ? "To " + letter.recipient_name
                    : "From " + letter.sender_name
            ),

            make("small", formatDate(letter.created_at))
        );

        let status = "";
        let statusClass = "";

        if (letter.is_draft) {

            status = "Draft";

        } else if (locked) {

            status = "Locked";
            statusClass = "locked";

        } else if (opened) {

            status = "Opened";
            statusClass = "opened";

        } else {

            status = own ? "Not opened yet" : "Unopened";
            statusClass = "unopened";
        }

        details.append(

            make(
                "div",
                status,
                "letter-status " + statusClass
            )
        );

        if (letter.unlock_at) {

            details.append(

                make(

                    "p",

                    "Opening date: " +
                        formatDateTime(letter.unlock_at)
                )
            );
        }

        if (letter.open_when) {

            details.append(

                make("p", letter.open_when)
            );
        }

        const actions = make(
            "div",
            null,
            "actions"
        );

        if (letter.is_draft && own) {

            actions.append(

                action(
                    "Continue writing",
                    () => editDraft(letter)
                )
            );

        } else {

            const openButton = action(

                locked ? "Locked" : "Open envelope",

                () => viewEnvelope(letter)
            );

            openButton.disabled = locked;

            actions.append(openButton);
        }

        if (own) {

            actions.append(

                action(

                    "Remove",

                    () => removeLetter(letter),

                    "remove-button"
                )
            );
        }

        details.append(actions);

        card.append(thumbnail, details);

        return card;
    }

    // ======================================
    // STATIONERY SELECTION
    // ======================================

    function selectTheme(theme) {

        currentTheme = validTheme(theme);

        get("writingPaper").className =
            "writing-paper theme-" + currentTheme;

        document.querySelectorAll(
            "[data-letter-theme]"
        ).forEach(button => {

            const selected =

                button.dataset.letterTheme ===
                currentTheme;

            button.classList.toggle(
                "selected",
                selected
            );

            button.setAttribute(
                "aria-pressed",
                String(selected)
            );
        });
    }

    document.querySelectorAll("[data-letter-theme]")
        .forEach(button => {

            button.onclick = () => {

                selectTheme(
                    button.dataset.letterTheme
                );
            };
        });

    // ======================================
    // DELIVERY SETTINGS
    // ======================================

    function updateDeliveryFields() {

        const mode = get("letterDelivery").value;

        get("scheduledFields").hidden =
            mode !== "scheduled";

        get("openWhenFields").hidden =
            mode !== "openwhen";

        get("letterUnlock").required =
            mode === "scheduled";

        get("letterCondition").required =
            mode === "openwhen";
    }

    get("letterDelivery").onchange =
        updateDeliveryFields;

    function updateCharacterCount() {

        get("letterCharacterCount").textContent =

            get("letterBody").value.length +
            " / 15000";
    }

    get("letterBody").oninput =
        updateCharacterCount;

    // ======================================
    // WRITE A NEW LETTER
    // ======================================

    function openEditor() {

        if (
            !authorized() ||
            saving ||
            editorLoading
        ) return;

        get("letterForm").reset();

        get("letterId").value = "";

        get("letterEditorTitle").textContent =
            "Write a letter ✿";

        get("letterFrom").textContent =
            memberName;

        get("letterTo").textContent =
            recipient();

        selectTheme("kuromi");

        updateDeliveryFields();
        updateCharacterCount();

        if (!get("letterEditor").open) {

            get("letterEditor").showModal();
        }
    }

    get("writeLetter").onclick = openEditor;

    get("closeLetterEditor").onclick = () => {

        if (saving) return;

        get("letterEditor").close();
    };

    get("letterEditor").addEventListener(
        "cancel",
        event => {

            if (saving) {
                event.preventDefault();
            }
        }
    );

    // ======================================
    // EDIT AN EXISTING DRAFT
    // ======================================

    async function editDraft(letter) {

        if (
            !authorized() ||
            saving ||
            editorLoading
        ) return;

        if (
            !letter.is_draft ||
            letter.sender_id !== memberId
        ) return;

        editorLoading = true;

        const token = generation;

        try {

            const result = await db

                .from("letter_contents")

                .select("body")

                .eq("letter_id", letter.id)

                .maybeSingle();

            const content = resultData(result);

            if (!sameSession(token)) return;

            get("letterForm").reset();

            get("letterId").value = letter.id;

            get("letterEditorTitle").textContent =
                "Continue your letter";

            get("letterFrom").textContent =
                memberName;

            get("letterTo").textContent =
                recipient();

            get("letterTitle").value =
                letter.title;

            get("letterBody").value =
                content?.body || "";

            selectTheme(letter.theme);

            if (letter.unlock_at) {

                get("letterDelivery").value =
                    "scheduled";

                get("letterUnlock").value =
                    localDateTime(letter.unlock_at);

            } else if (letter.open_when) {

                get("letterDelivery").value =
                    "openwhen";

                get("letterCondition").value =
                    letter.open_when;

            } else {

                get("letterDelivery").value =
                    "now";
            }

            updateDeliveryFields();
            updateCharacterCount();

            if (!get("letterEditor").open) {

                get("letterEditor").showModal();
            }

        } catch (error) {

            console.error(error);

            if (sameSession(token)) {

                notify("Unable to open draft.");
            }

        } finally {

            editorLoading = false;
        }
    }

    // ======================================
    // SAVE OR SEND A LETTER
    // ======================================

    get("letterForm").addEventListener(

        "submit",

        async event => {

            event.preventDefault();

            if (!authorized() || saving) return;

            const sendNow =

                event.submitter?.value === "send";

            const rawTitle =
                get("letterTitle").value.trim();

            const title =
                rawTitle || "Untitled letter";

            const body =
                get("letterBody").value.trim();

            if (sendNow && (!rawTitle || !body)) {

                notify(
                    "Please write a title and letter first."
                );

                return;
            }

            const mode =

                get("letterDelivery").value;

            let unlockAt = null;
            let openWhen = "";

            if (mode === "scheduled") {

                const value =
                    get("letterUnlock").value;

                if (value) {

                    const date = new Date(value);

                    if (
                        !Number.isFinite(date.getTime())
                    ) {

                        notify("Invalid opening date.");

                        return;
                    }

                    if (
                        sendNow &&
                        date.getTime() <= Date.now()
                    ) {

                        notify(
                            "Choose a future opening time."
                        );

                        return;
                    }

                    unlockAt = date.toISOString();

                } else if (sendNow) {

                    notify("Choose an opening date.");

                    return;
                }
            }

            if (mode === "openwhen") {

                openWhen =

                    get("letterCondition")
                        .value.trim();

                if (sendNow && !openWhen) {

                    notify(
                        "Write an opening instruction."
                    );

                    return;
                }
            }

            if (

                sendNow &&

                !confirm(

                    "Seal and send this letter to " +
                    recipient() + "?"

                )

            ) return;

            saving = true;

            const token = generation;

            const buttons = get("letterForm")
                .querySelectorAll("button");

            buttons.forEach(button => {

                button.disabled = true;
            });

            let id = get("letterId").value;

            try {

                const payload = {

                    recipient_name: recipient(),

                    title,

                    theme: currentTheme,

                    open_when: openWhen,

                    unlock_at: unlockAt,

                    is_draft: true
                };

                // First, save the envelope as a draft.

                if (id) {

                    const result = await db

                        .from("letters")

                        .update(payload)

                        .eq("id", id)

                        .eq("is_draft", true)

                        .select("id")

                        .single();

                    resultData(result);

                } else {

                    const result = await db

                        .from("letters")

                        .insert(payload)

                        .select("id")

                        .single();

                    id = resultData(result).id;

                    if (!sameSession(token)) return;

                    get("letterId").value = id;
                }

                if (!sameSession(token)) return;

                // Save the private contents.

                const contents = await db

                    .from("letter_contents")

                    .upsert(

                        {
                            letter_id: id,
                            body
                        },

                        {
                            onConflict: "letter_id"
                        }
                    );

                resultData(contents);

                if (!sameSession(token)) return;

                // Publish only after contents are saved.

                if (sendNow) {

                    const result = await db

                        .from("letters")

                        .update({
                            is_draft: false
                        })

                        .eq("id", id)

                        .eq("is_draft", true)

                        .select("id")

                        .single();

                    resultData(result);
                }

                if (!sameSession(token)) return;

                get("letterEditor").close();

                get("letterForm").reset();

                get("letterId").value = "";

                selectTab(
                    sendNow ? "sent" : "drafts"
                );

                notify(

                    sendNow

                        ? "Letter sealed and sent ✿"

                        : "Draft saved ✿"
                );

            } catch (error) {

                console.error(error);

                if (sameSession(token)) {

                    notify(
                        "Could not finish saving. Check your drafts before retrying."
                    );
                }

            } finally {

                saving = false;

                buttons.forEach(button => {

                    button.disabled = false;
                });

                if (sameSession(token)) {

                    await loadLetters();
                }
            }
        }
    );

    // ======================================
    // VIEW THE ENVELOPE
    // ======================================

    function viewEnvelope(letter) {

        if (!authorized() || opening) return;

        if (isLocked(letter)) {

            notify(

                "This letter opens on " +
                formatDateTime(letter.unlock_at)
            );

            return;
        }

        activeLetter = letter;

        clearTimeout(revealTimer);

        const theme = validTheme(letter.theme);

        get("envelopeStage").className =
            "envelope-stage theme-" + theme;

        get("revealedPaper").className =
            "revealed-paper theme-" + theme;

        get("animatedEnvelope")
            .classList.remove("open");

        get("animatedEnvelope").disabled = false;

        get("envelopePaperTitle").textContent =
            letter.title;

        get("viewerHeading").textContent =
            letter.sender_id === memberId

                ? "Letter to " + letter.recipient_name

                : "Letter from " + letter.sender_name;

        get("envelopeInstruction").textContent =

            "Tap the envelope to open.";

        get("revealedBody").textContent = "";

        get("letterReveal").hidden = true;

        get("letterViewer").showModal();
    }

    // ======================================
    // OPEN THE ANIMATED ENVELOPE
    // ======================================

    get("animatedEnvelope").onclick = async () => {

        if (
            !activeLetter ||
            !authorized() ||
            opening
        ) return;

        if (

            get("animatedEnvelope")
                .classList.contains("open")

        ) return;

        opening = true;

        const letter = activeLetter;

        const token = generation;

        get("animatedEnvelope").disabled = true;

        get("envelopeInstruction").textContent =
            "Opening your letter...";

        try {

            // Server-side RLS checks whether the
            // recipient is allowed to read this letter.

            const result = await db

                .from("letter_contents")

                .select("body")

                .eq("letter_id", letter.id)

                .maybeSingle();

            const content = resultData(result);

            if (
                !sameSession(token) ||
                activeLetter?.id !== letter.id ||
                !get("letterViewer").open
            ) return;

            if (!content) {

                get("envelopeInstruction").textContent =
                    "This letter is not available to open yet.";

                return;
            }

            get("revealedTitle").textContent =
                letter.title;

            get("revealedDate").textContent =
                formatDate(letter.created_at);

            get("revealedBody").textContent =
                content.body;

            get("revealedSignature").textContent =
                "— " + letter.sender_name;

            get("animatedEnvelope")
                .classList.add("open");

            const reducedMotion = window.matchMedia(

                "(prefers-reduced-motion: reduce)"

            ).matches;

            revealTimer = setTimeout(async () => {

                if (
                    !sameSession(token) ||
                    !get("letterViewer").open ||
                    activeLetter?.id !== letter.id
                ) return;

                get("letterReveal").hidden = false;

                get("envelopeInstruction").textContent =
                    "A little something worth keeping.";

                get("letterReveal").scrollIntoView({

                    behavior:
                        reducedMotion ? "auto" : "smooth",

                    block: "start"
                });

                // Record that the recipient opened it.

                if (
                    letter.sender_id !== memberId &&
                    !isOpened(letter)
                ) {

                    const read = await db

                        .from("letter_reads")

                        .insert({
                            letter_id: letter.id
                        });

                    if (
                        read.error &&
                        read.error.code !== "23505"
                    ) {

                        console.error(read.error);

                        if (sameSession(token)) {

                            notify(
                                "Letter opened, but read status could not be saved."
                            );
                        }
                    }

                    if (sameSession(token)) {

                        loadLetters();
                    }
                }

            }, reducedMotion ? 0 : 1400);

        } catch (error) {

            console.error(error);

            if (sameSession(token)) {

                get("envelopeInstruction").textContent =
                    "Unable to open this letter. Try again.";
            }

        } finally {

            opening = false;

            if (sameSession(token)) {

                get("animatedEnvelope").disabled = false;
            }
        }
    };

    get("closeLetterViewer").onclick = () => {

        get("letterViewer").close();
    };

    get("letterViewer").addEventListener(

        "close",

        () => {

            clearTimeout(revealTimer);

            activeLetter = null;

            get("revealedBody").textContent = "";

            get("revealedTitle").textContent = "";

            get("revealedSignature").textContent = "";

            get("letterReveal").hidden = true;

            get("animatedEnvelope")
                .classList.remove("open");
        }
    );

    // ======================================
    // REMOVE LETTER
    // ======================================

    async function removeLetter(letter) {

        if (
            !authorized() ||
            saving ||
            letter.sender_id !== memberId
        ) return;

        if (!confirm(

            "Remove this letter permanently? " +
            "It will also disappear for the recipient."

        )) return;

        const token = generation;

        saving = true;

        try {

            const result = await db

                .from("letters")

                .delete()

                .eq("id", letter.id)

                .select("id")

                .single();

            resultData(result);

            if (!sameSession(token)) return;

            notify("Letter removed.");

        } catch (error) {

            console.error(error);

            if (sameSession(token)) {

                notify("Unable to remove letter.");
            }

        } finally {

            saving = false;

            if (sameSession(token)) {

                await loadLetters();
            }
        }
    }

    // ======================================
    // LOGIN AND LOGOUT INTEGRATION
    // ======================================

    setInterval(() => {

        if (cloudReady && cloudUser) {

            if (
                memberId &&
                memberId !== cloudUser.id
            ) {

                clearLetters();
            }

            if (!memberId) {

                startLetters();
            }

        } else if (memberId) {

            clearLetters();
        }

    }, 500);

    db.auth.onAuthStateChange(event => {

        if (event === "SIGNED_OUT") {

            setTimeout(clearLetters, 0);
        }
    });

    // ======================================
    // AUTOMATIC SYNCHRONIZATION
    // ======================================

    document.querySelectorAll('[data-page="letters"]')

        .forEach(button => {

            button.addEventListener(

                "click",

                () => {

                    navigate("letters");

                    loadLetters();
                }
            );
        });

    setInterval(() => {

        if (
            authorized() &&
            !document.hidden
        ) {

            loadLetters();
        }

    }, 10000);

    window.addEventListener("focus", () => {

        if (authorized()) {

            loadLetters();
        }
    });

    updateDeliveryFields();

    selectTheme("kuromi");

})();

