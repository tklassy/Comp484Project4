// kurland is my assigned location in grid e1
// each set of coordinates covers one building on the satellite map
const locations = [
    {
        name: "Kurland Lecture Hall",
        bounds: { north: 34.236834, south: 34.236399, west: -118.528494, east: -118.527507 }
    },
    {
        name: "Jacaranda Hall",
        bounds: { north: 34.242160, south: 34.240990, west: -118.529460, east: -118.527760 }
    },
    {
        name: "Arbor Grill",
        bounds: { north: 34.241410, south: 34.241015, west: -118.529930, east: -118.529495 }
    },
    {
        // the veterans resource center is just west of the src
        name: "Veterans Resource Center",
        bounds: { north: 34.239830, south: 34.239460, west: -118.525720, east: -118.525290 }
    },
    {
        name: "Student Recreation Center",
        bounds: { north: 34.240692, south: 34.239264, west: -118.525250, east: -118.524610 }
    }
];

// save the parts of the page that change during a game
const board = document.querySelector("#board");
const round = document.querySelector("#round");
const question = document.querySelector("#prompt");
const message = document.querySelector("#message");
const score = document.querySelector("#score");
const time = document.querySelector("#time");
const best = document.querySelector("#best");
const answers = document.querySelector("#answers");
const action = document.querySelector("#action");
const restart = document.querySelector("#restart");
const reset = document.querySelector("#reset");
const keyForm = document.querySelector("#key-form");

let map;
let loadTimer;
let startTime;
let timer;
let correct = 0;
let remaining = [];
let target = null;
const rectangles = [];

// use the actual time passed instead of counting timer ticks
function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    return minutes + ":" + String(seconds % 60).padStart(2, "0");
}

function showTime() {
    const seconds = Math.floor((Date.now() - startTime) / 1000);
    time.textContent = formatTime(seconds);
    return seconds;
}

function updateBest(seconds) {
    // read the old score on page load and compare it after the last guess
    const key = "csun-google-best";
    try {
        let record = JSON.parse(localStorage.getItem(key));
        const betterScore = !record || correct > record.score;
        const fasterTie = record && correct === record.score && seconds < record.time;

        if (seconds !== undefined && (betterScore || fasterTie)) {
            record = { score: correct, time: seconds };
            localStorage.setItem(key, JSON.stringify(record));
        }
        if (record) best.textContent = record.score + " / " + locations.length + " in " + formatTime(record.time);
    } catch {
        // the player can still finish the quiz if storage is turned off
        best.textContent = "Storage unavailable";
    }
}

function resetQuiz() {
    // stop the clock and ignore map clicks until the next quiz starts
    clearInterval(timer);
    time.textContent = "0:00";
    target = null;
    remaining = [];

    // clear this attempt and keep the saved personal best
    for (const rectangle of rectangles) rectangle.setMap(null);
    rectangles.length = 0;
    board.className = "";
    answers.replaceChildren();
    correct = 0;
    score.textContent = "0 / " + locations.length;
    round.textContent = locations.length + " locations";
    question.textContent = "Campus map";
    message.textContent = "Ready to play.";
    action.textContent = "Start Quiz";
    action.hidden = false;
    restart.disabled = true;
    reset.disabled = true;
}

function startQuiz() {
    resetQuiz();
    remaining = locations.slice();
    restart.disabled = false;
    reset.disabled = false;

    // start timing when the first question appears
    startTime = Date.now();
    timer = setInterval(showTime, 1000);
    askQuestion();
}

function askQuestion() {
    // remove the random pick from our copy so we can't ask for it twice
    const pick = Math.floor(Math.random() * remaining.length);
    target = remaining.splice(pick, 1)[0];
    round.textContent = "Location " + (locations.length - remaining.length) + " of " + locations.length;
    question.textContent = target.name;
    message.textContent = "Double-click this location on the map.";
    board.className = "";
    action.hidden = true;
}

function showArea(bounds, hit) {
    // outline the building even if the player clicked somewhere else
    const color = hit ? "#087638" : "#c32626";
    const previous = rectangles[rectangles.length - 1];
    if (previous) previous.setOptions({ strokeOpacity: 0.6, fillOpacity: 0.24 });

    // keep the boxes until the next game so the player can review them
    const rectangle = new google.maps.Rectangle({
        map: map,
        bounds: bounds,
        strokeColor: color,
        strokeWeight: 2,
        fillColor: color,
        fillOpacity: 0.4,
        clickable: false
    });
    rectangles.push(rectangle);
}

function checkGuess(event) {
    // ignore extra double-clicks while the player reads the result
    if (!target || !event.latLng) return;

    // use the same box to check the guess and show the answer
    const bounds = new google.maps.LatLngBounds(target.bounds);
    const hit = bounds.contains(event.latLng);
    if (hit) correct++;
    score.textContent = correct + " / " + locations.length;
    showArea(bounds, hit);

    // the class tells css which border color and animation to use
    board.className = hit ? "correct" : "incorrect";
    const result = document.createElement("strong");
    result.textContent = hit ? "Correct" : "Incorrect";
    result.className = board.className;

    // add one row per guess so all five answers stay on the scoreboard
    const row = document.createElement("li");
    row.append(target.name, result);
    answers.appendChild(row);
    message.textContent = hit ? "Correct! Look for the green box." : "Incorrect. The red box shows the answer.";
    target = null;
    action.hidden = false;
    action.textContent = "Next Location";

    // stop the timer as soon as the fifth answer is in
    if (remaining.length === 0) {
        clearInterval(timer);
        updateBest(showTime());
        round.textContent = "Quiz complete";
        question.textContent = correct + " correct, " + (locations.length - correct) + " incorrect";
        action.textContent = "Play Again";
        restart.disabled = true;
    }
}

// the same button starts a new game or moves to the next location
action.addEventListener("click", function () {
    if (remaining.length) askQuestion();
    else startQuiz();
});
restart.addEventListener("click", startQuiz);
reset.addEventListener("click", resetQuiz);

// fit the five locations together, including both buildings by the usu
function initMap() {
    if (!loadTimer) return;
    const campus = new google.maps.LatLngBounds();
    for (const place of locations) campus.union(new google.maps.LatLngBounds(place.bounds));

    // satellite view shows the roofs without giving away the building names
    // keep the camera facing straight down and turn off panning and zooming
    map = new google.maps.Map(document.querySelector("#map"), {
        mapTypeId: "satellite",
        tilt: 0,
        gestureHandling: "none",
        disableDefaultUI: true,
        zoomControl: false,
        keyboardShortcuts: false,
        clickableIcons: false,
        isFractionalZoomEnabled: true,
        draggableCursor: "crosshair"
    });

    // refit the campus when the window changes size
    map.fitBounds(campus, 16);
    window.addEventListener("resize", () => map.fitBounds(campus, 16));
    map.addListener("dblclick", checkGuess);

    // wait for the imagery before letting the player start the timer
    google.maps.event.addListenerOnce(map, "tilesloaded", function () {
        if (!loadTimer) return;
        clearTimeout(loadTimer);
        loadTimer = null;
        message.textContent = "Ready to play.";
        action.disabled = false;
    });
}

function mapError() {
    // stop the game if google rejects the key or the map can't load
    clearTimeout(loadTimer);
    loadTimer = null;
    clearInterval(timer);
    target = null;
    board.hidden = true;
    action.hidden = false;
    action.disabled = true;
    restart.disabled = true;
    reset.disabled = true;
    message.textContent = "Google Maps could not load. Check your key and connection, then reload.";
}

function loadMap(key) {
    keyForm.hidden = true;
    board.hidden = false;
    message.textContent = "Loading Google Maps...";
    window.gm_authFailure = mapError;
    loadTimer = setTimeout(mapError, 20000);

    // google calls initmap after the maps javascript api is ready
    const script = document.createElement("script");
    script.onerror = mapError;
    script.src = "https://maps.googleapis.com/maps/api/js?key=" +
        encodeURIComponent(key) + "&loading=async&callback=initMap";
    document.head.appendChild(script);
}

updateBest();
if (window.campusMapKey) {
    loadMap(window.campusMapKey);
} else {
    // let a local copy run without saving a key in the project files
    board.hidden = true;
    keyForm.hidden = false;
    message.textContent = "Enter a Maps key to load the campus.";
    keyForm.addEventListener("submit", function (event) {
        event.preventDefault();
        loadMap(document.querySelector("#key").value.trim());
        keyForm.reset();
    });
}
