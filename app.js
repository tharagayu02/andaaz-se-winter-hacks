var LAMBDA_URL = "https://2duz7xxi7lkxmekn3ckspj2h7u0racnw.lambda-url.ap-south-1.on.aws/ ";

var currentRecipe = null;
var currentStepIdx = 0;
var timerSeconds = 0;
var timerInterval = null;
var kitchenRecognition = null;
var dadiRecorder = null;
var isRecordingDadi = false;

var handsFreeActive = false;
var isAwakeForConversation = false;
var conversationTimeout = null;

// 1. Falling Festive Indian Foods Background
(function spawnFestiveFoods() {
  var container = document.getElementById("foodRain");
  if (!container) return;
  var foods = new Array("🪔", "🥕", "🍯", "🥟", "🍵", "🥜", "🥥", "🌶️", "🍚", "✨");
  for (var i = 0; i < 20; i++) {
    var el = document.createElement("div");
    el.className = "falling-food";
    el.textContent = foods.at(i % foods.length);
    el.style.left = Math.floor(Math.random() * 96) + "%";
    el.style.animationDuration = (10 + Math.random() * 12) + "s";
    el.style.animationDelay = (-Math.random() * 15) + "s";
    el.style.fontSize = (24 + Math.floor(Math.random() * 14)) + "px";
    container.appendChild(el);
  }
})();

// 2. Festive Indian Dishes & Search Filter
var SAMPLES = {
  halwa: "Beta, for winter Gajar Ka Halwa, take 1 kilo sweet red Delhi carrots, peel and grate them. Heat thoda sa pure desi ghee in a heavy kadhai and roast the carrots on medium flame until their color deepens and raw smell disappears. Add andaaz se full-cream milk—just enough to cover them—and simmer till milk reduces completely. Mix in sugar swaad anusaar, freshly crushed green elaichi, and ghee-roasted cashews.",
  ladoo: "For Makar Sankranti Til-Gud Ladoo, dry roast 2 cups white sesame seeds (til) in a heavy pan on low flame until they puff up and crackle. In another pan, melt 1.5 cups crushed jaggery (gud) with a spoon of desi ghee and 2 spoons water until it reaches soft-ball stage. Mix in the warm til and crushed elaichi, grease your palms with ghee, and shape into ladoos while warm.",
  gond: "For winter Gond Pak, fry half cup edible gum (gond) in plenty of pure desi ghee on low flame until it puffs up crisp like popcorn, then crush lightly. In the same ghee, roast 1 cup whole wheat flour (atta) until nutty brown and fragrant. Turn off heat, mix in powdered jaggery swaad anusaar, crushed almonds, dry ginger powder (sonth), and spread on a greased thali to cut squares.",
  chai: "Take 1.5 cups water and bring it to a boil. Lightly crush fresh winter adrak, 2 green elaichi pods, and 4 tulsi leaves. Once water bubbles, add 2 spoons Assam chai patti and let it brew deep amber. Pour in full-cream milk andaaz se till it turns rich caramel, add sugar or jaggery powder, and give it two rolling ubaals before straining."
};

document.getElementById("festiveSearchInput").oninput = function() {
  var q = this.value.toLowerCase().trim();
  var buttons = document.querySelectorAll("#festiveChipsRow button[data-dish]");
  buttons.forEach(function(btn) {
    var text = btn.textContent.toLowerCase();
    btn.style.display = (!q || text.includes(q)) ? "inline-block" : "none";
  });
};

document.querySelectorAll("#festiveChipsRow button[data-dish]").forEach(function(btn) {
  btn.onclick = function() {
    var key = btn.getAttribute("data-dish");
    document.getElementById("notesInput").value = SAMPLES[key] || "";
  };
});

document.getElementById("clearInputBtn").onclick = function() {
  document.getElementById("notesInput").value = "";
  document.getElementById("festiveSearchInput").value = "";
  document.querySelectorAll("#festiveChipsRow button[data-dish]").forEach(function(b) {
    b.style.display = "inline-block";
  });
};

// 3. Continuous "Record Dadi" Recorder
document.getElementById("micBtn").onclick = function() {
  var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return alert("Voice recording is supported in Chrome or Edge.");

  var btn = document.getElementById("micBtn");
  var label = document.getElementById("micLabel");

  if (isRecordingDadi && dadiRecorder) {
    isRecordingDadi = false;
    dadiRecorder.stop();
    btn.classList.remove("btn-recording");
    label.textContent = "Record Dadi (Start)";
    return;
  }

  dadiRecorder = new SpeechRec();
  dadiRecorder.lang = "en-IN";
  dadiRecorder.continuous = true;
  dadiRecorder.interimResults = false;
  isRecordingDadi = true;
  btn.classList.add("btn-recording");
  label.textContent = "⏹ Stop Recording";

  dadiRecorder.onresult = function(e) {
    var transcript = e.results.item(e.results.length - 1).item(0).transcript;
    var box = document.getElementById("notesInput");
    box.value = (box.value + " " + transcript).trim();
  };

  dadiRecorder.onend = function() {
    if (isRecordingDadi) {
      try { dadiRecorder.start(); } catch (err) {}
    } else {
      btn.classList.remove("btn-recording");
      label.textContent = "Record Dadi (Start)";
    }
  };

  dadiRecorder.start();
};

// 4. Generate Festive Recipe & Story
document.getElementById("generateBtn").onclick = async function() {
  if (isRecordingDadi && dadiRecorder) {
    isRecordingDadi = false;
    dadiRecorder.stop();
  }

  var notes = document.getElementById("notesInput").value.trim();
  var servings = document.getElementById("servingsSelect").value;
  if (!notes) return alert("Please record Dadi or enter notes for a festive Indian dish first.");

  var btn = document.getElementById("generateBtn");
  var status = document.getElementById("statusMsg");
  btn.disabled = true;
  btn.textContent = "⏳ Decoding with Amazon Bedrock...";
  status.textContent = "Writing festive story, decoding 'andaaz se' spices & saving to DynamoDB...";
  status.classList.remove("hidden");

  try {
    var res = await fetch(LAMBDA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate", notes: notes, servings: servings })
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to generate recipe");

    currentRecipe = data;
    renderRecipe(data);
    status.classList.add("hidden");
  } catch (err) {
    status.textContent = "Error: " + err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ Decode Festive Recipe";
  }
};

function renderRecipe(r) {
  document.getElementById("recipeContainer").classList.remove("hidden");
  document.getElementById("recipeIdBadge").textContent = r.recipe_id || "SAVED";
  document.getElementById("dishTitle").textContent = r.dish_name || "Festive Recipe";
  document.getElementById("dishMeta").textContent = "Prep: " + (r.prep_time || "-") + " • Cook: " + (r.cook_time || "-") + " • " + (r.servings || "");
  document.getElementById("dishDesc").textContent = r.dish_description || "";

  var tGrid = document.getElementById("translationsGrid");
  tGrid.innerHTML = "";
  (r.andaaz_translations || new Array()).forEach(function(t) {
    var d = document.createElement("div");
    d.className = "trans-card";
    d.innerHTML = '<div style="font-size:12px;font-weight:700;color:#b91c1c;">“' + t.original_phrase + '”</div>' +
      '<div style="font-size:16px;font-weight:800;margin:3px 0;color:#451a03;">→ ' + t.exact_measurement + '</div>' +
      '<div style="font-size:12px;color:#57534e;">' + t.why_it_matters + '</div>';
    tGrid.appendChild(d);
  });

  var iList = document.getElementById("ingredientsList");
  iList.innerHTML = "";
  (r.ingredients || new Array()).forEach(function(i) {
    var li = document.createElement("li");
    li.textContent = i;
    iList.appendChild(li);
  });

  var wList = document.getElementById("warningsList");
  wList.innerHTML = "";
  (r.rookie_mistakes_to_avoid || new Array()).forEach(function(w) {
    var li = document.createElement("li");
    li.textContent = w;
    wList.appendChild(li);
  });

  var sList = document.getElementById("stepsList");
  sList.innerHTML = "";
  (r.steps || new Array()).forEach(function(s, idx) {
    var box = document.createElement("div");
    box.className = "step-box";
    var timerHtml = s.timer_minutes > 0 ? '<span class="timer-pill">⏱️ ' + s.timer_minutes + ' min</span>' : '';
    box.innerHTML =
      '<div class="row" style="margin-bottom:6px;">' +
        '<strong style="color:#7c2d12;">Step ' + s.step_number + '</strong>' +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' + timerHtml +
          '<label class="file-btn" style="background:#b91c1c;">📸 Take Photo<input type="file" accept="image/*" capture="environment" class="cam-input" style="display:none;" /></label>' +
          '<label class="file-btn">🖼️ Upload<input type="file" accept="image/*" class="up-input" style="display:none;" /></label>' +
        '</div>' +
      '</div>' +
      '<p style="font-size:14px;margin:6px 0;">' + s.instruction + '</p>' +
      '<p style="font-size:12px;color:#92400e;">👀 <strong>Visual Cue:</strong> ' + s.visual_cue + '</p>' +
      '<div id="panResult-' + idx + '" class="hidden"></div>';

    box.querySelector(".cam-input").onchange = function(ev) { checkPanPhoto(ev, idx); };
    box.querySelector(".up-input").onchange = function(ev) { checkPanPhoto(ev, idx); };
    sList.appendChild(box);
  });
}

function checkPanPhoto(event, stepIdx) {
  var file = event.target.files.item(0);
  if (!file) return;
  var resultBox = document.getElementById("panResult-" + stepIdx);
  resultBox.className = "pan-box";
  resultBox.textContent = "🔍 Dadi is inspecting your pan photo via Amazon Bedrock Vision & saving to S3...";

  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = async function() {
      var canvas = document.createElement("canvas");
      var scale = Math.min(800 / img.width, 1);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      var dataUrl = canvas.toDataURL("image/jpeg", 0.8);
var base64Data = dataUrl.slice(dataUrl.indexOf(",") + 1);
var step = currentRecipe.steps.at(stepIdx);
try {
var res = await fetch(LAMBDA_URL, {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({
action: "check_pan",
image_base64: base64Data,
step_instruction: step.instruction,
visual_cue: step.visual_cue
})
});
var fb = await res.json();
if (!res.ok) throw new Error(fb.error || "Vision check failed");
resultBox.className = fb.status === "ready" ? "pan-box pan-ready" : (fb.status === "warning" ? "pan-box pan-warn" : "pan-box");
var extra = fb.extra_minutes_needed > 0 ? '⏳ Suggested extra time: +' + fb.extra_minutes_needed + ' min' : '';
resultBox.innerHTML = '👵 Dadi Verdict: ' + fb.verdict_title + '' + fb.dadi_feedback + '' + extra;
speakText(fb.verdict_title + ". " + fb.dadi_feedback);
} catch (err) {
resultBox.className = "pan-box pan-warn";
resultBox.textContent = "Error: " + err.message;
}
};
img.src = e.target.result;
};
reader.readAsDataURL(file);
}
// 5. INDIAN FEMALE VOICE + SMOOTH CONTINUOUS "HEY DADI" CO-PILOT
window.currentUtterance = null; // Prevents Chrome from cutting off voice mid-sentence

function getIndianFemaleVoice() {
  var voices = window.speechSynthesis.getVoices() || new Array();
  var preferredNames = new Array("Neerja", "Heera", "Veena", "Lekha", "Raveena", "Swara", "Aditi", "Google हिन्दी", "India");
  for (var p = 0; p < preferredNames.length; p++) {
    for (var i = 0; i < voices.length; i++) {
      var v = voices.at(i);
      if (v.name.includes(preferredNames.at(p)) && !v.name.toLowerCase().includes("male") && !v.name.includes("Ravi") && !v.name.includes("Prabhat")) {
        return v;
      }
    }
  }
  for (var j = 0; j < voices.length; j++) {
    var v2 = voices.at(j);
    if ((v2.lang === "en-IN" || v2.lang === "hi-IN") && !v2.name.toLowerCase().includes("male")) {
      return v2;
    }
  }
  return null;
}

if (typeof window !== "undefined" && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = function() { getIndianFemaleVoice(); };
}

function setAssistantVisualState(mode) {
  var orb = document.getElementById("wakeOrb");
  var badge = document.getElementById("wakeBadge");
  if (!orb || !badge) return;
  orb.className = "wake-orb";
  if (mode === "awake") {
    orb.classList.add("orb-awake");
    badge.textContent = "🟢 LISTENING FOR YOUR QUESTION / COMMAND...";
    badge.style.color = "#4ade80";
  } else if (mode === "speaking") {
    orb.classList.add("orb-speaking");
    badge.textContent = "🔊 DADI IS SPEAKING...";
    badge.style.color = "#fbbf24";
  } else {
    badge.textContent = "● WAKE WORD STANDBY: SAY 'HEY DADI'";
    badge.style.color = "#fbbf24";
  }
}

document.getElementById("openKitchenBtn").onclick = async function() {
  if (!currentRecipe || !currentRecipe.steps || !currentRecipe.steps.length) return;
  try {
    var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(function(track) { track.stop(); });
  } catch (permErr) {
    alert("Please allow microphone access in your browser for 'Hey Dadi' hands-free mode.");
    return;
  }

  handsFreeActive = true;
  isAwakeForConversation = false;
  document.getElementById("kitchenModal").classList.remove("hidden");
  displayKitchenStep(0, false);
  speakText("Namaste beta! Say Hey Dadi followed by your command, like Hey Dadi tell me the first step.");
};

document.getElementById("closeKitchenBtn").onclick = function() {
  handsFreeActive = false;
  isAwakeForConversation = false;
  clearTimeout(conversationTimeout);
  document.getElementById("kitchenModal").classList.add("hidden");
  stopAllSpeech();
  clearInterval(timerInterval);
  stopWakeListener();
};

function stopAllSpeech() {
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  window.currentUtterance = null;
  setAssistantVisualState(isAwakeForConversation ? "awake" : "standby");
}

function stopWakeListener() {
  if (kitchenRecognition) {
    kitchenRecognition.onend = null;
    try { kitchenRecognition.abort(); } catch (err) {}
    kitchenRecognition = null;
  }
}

document.getElementById("stopVoiceBtn").onclick = function() {
  stopAllSpeech();
  startWakeWordLoop();
};
document.getElementById("prevStepBtn").onclick = function() { displayKitchenStep(currentStepIdx - 1, true); };
document.getElementById("nextStepBtn").onclick = function() { displayKitchenStep(currentStepIdx + 1, true); };
document.getElementById("readStepBtn").onclick = function() { speakCurrentStep(); };
document.getElementById("talkDadiMicBtn").onclick = function() {
  stopAllSpeech();
  wakeUpDadi("Haan beta, bolo? Main sun rahi hoon.");
};

function speakText(text) {
  if (!text) return;
  // Always show Dadi's spoken message visibly in the chat box too
  var replyBox = document.getElementById("dadiReplyBox");
  if (replyBox) replyBox.textContent = "👵 Dadi: " + text;

  stopAllSpeech();
  stopWakeListener();
  setAssistantVisualState("speaking");

  var utter = new SpeechSynthesisUtterance(text);
  window.currentUtterance = utter;
  var indianVoice = getIndianFemaleVoice();
  if (indianVoice) {
    utter.voice = indianVoice;
    utter.lang = indianVoice.lang;
  } else {
    utter.lang = "en-IN";
  }
  utter.pitch = 1.06;
  utter.rate = 0.94;

  var finished = false;
  function onSpeechDone() {
    if (finished) return;
    finished = true;
    window.currentUtterance = null;
    if (handsFreeActive) {
      setAssistantVisualState(isAwakeForConversation ? "awake" : "standby");
      startWakeWordLoop();
    }
  }

  utter.onend = onSpeechDone;
  utter.onerror = onSpeechDone;
  window.speechSynthesis.speak(utter);

  // Safety fallback in case browser speech synthesis stalls
  setTimeout(function() {
    if (!window.speechSynthesis.speaking && !finished) {
      onSpeechDone();
    }
  }, Math.max(4000, text.length * 85));
}

function displayKitchenStep(idx, shouldSpeak) {
  currentStepIdx = Math.max(0, Math.min(idx, currentRecipe.steps.length - 1));
  var s = currentRecipe.steps.at(currentStepIdx);
  document.getElementById("kmStepCounter").textContent = "STEP " + s.step_number + " OF " + currentRecipe.steps.length;
  document.getElementById("kmInstruction").textContent = s.instruction;
  document.getElementById("kmVisualCue").textContent = s.visual_cue;

  clearInterval(timerInterval);
  timerInterval = null;
  timerSeconds = (s.timer_minutes || 0) * 60;
  updateTimerDisplay();
  document.getElementById("kmTimerBox").style.display = timerSeconds > 0 ? "inline-flex" : "none";
  document.getElementById("kmTimerBtn").textContent = "▶ Start Timer";
  if (shouldSpeak) speakCurrentStep();
}

function speakCurrentStep() {
  var s = currentRecipe.steps.at(currentStepIdx);
  speakText("Step " + s.step_number + ". " + s.instruction + ". Dhyaan se dekhna beta: " + s.visual_cue);
}

function updateTimerDisplay() {
  var m = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
  var s = String(timerSeconds % 60).padStart(2, "0");
  document.getElementById("kmTimerDisplay").textContent = m + ":" + s;
}

document.getElementById("kmTimerBtn").onclick = function() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    document.getElementById("kmTimerBtn").textContent = "▶ Resume Timer";
    return;
  }
  document.getElementById("kmTimerBtn").textContent = "⏸ Pause";
  timerInterval = setInterval(function() {
    if (timerSeconds > 0) {
      timerSeconds--;
      updateTimerDisplay();
    } else {
      clearInterval(timerInterval);
      timerInterval = null;
      speakText("Arre beta, timer poora ho gaya! Kadhai check karo.");
    }
  }, 1000);
};

function wakeUpDadi(greetingText) {
  isAwakeForConversation = true;
  setAssistantVisualState("awake");
  document.getElementById("voiceHeard").textContent = "🟢 Awake! Ask a question or say 'first step', 'next step', 'start timer'...";
  clearTimeout(conversationTimeout);
  conversationTimeout = setTimeout(function() {
    isAwakeForConversation = false;
    setAssistantVisualState("standby");
    document.getElementById("voiceHeard").textContent = "Standby: Say 'Hey Dadi' to wake me up anytime.";
  }, 20000);

  if (greetingText) {
    speakText(greetingText);
  } else {
    startWakeWordLoop();
  }
}

function handleCommandOrQuestion(utterance) {
  var lower = utterance.toLowerCase().trim();
  wakeUpDadi(null);

  if (lower.includes("first step") || lower.includes("step 1") || lower.includes("step one")) {
    displayKitchenStep(0, true);
  } else if (lower.includes("second step") || lower.includes("step 2") || lower.includes("step two")) {
    displayKitchenStep(1, true);
  } else if (lower.includes("third step") || lower.includes("step 3") || lower.includes("step three")) {
    displayKitchenStep(2, true);
  } else if (lower.includes("next")) {
    displayKitchenStep(currentStepIdx + 1, true);
  } else if (lower.includes("back") || lower.includes("previous")) {
    displayKitchenStep(currentStepIdx - 1, true);
  } else if (lower.includes("repeat") || lower.includes("again") || lower.includes("read")) {
    speakCurrentStep();
  } else if (lower.includes("timer")) {
    if (lower.includes("stop") || lower.includes("pause") || lower.includes("off")) {
      if (timerInterval) document.getElementById("kmTimerBtn").click();
      speakText("Theek hai beta, timer rok diya hai.");
    } else {
      if (!timerInterval) document.getElementById("kmTimerBtn").click();
      speakText("Theek hai beta, timer shuru kar diya hai.");
    }
  } else if (lower.includes("stop") || lower.includes("quiet") || lower.includes("sleep")) {
    isAwakeForConversation = false;
    stopAllSpeech();
    document.getElementById("voiceHeard").textContent = "Standby: Say 'Hey Dadi' to wake me up.";
  } else if (utterance.length > 2) {
    askDadiLive(utterance);
  }
}

async function askDadiLive(questionText) {
  if (!questionText) return;
  stopWakeListener();
  var replyBox = document.getElementById("dadiReplyBox");
  replyBox.textContent = "👵 Dadi is thinking...";
  var s = currentRecipe.steps.at(currentStepIdx);

  try {
    var res = await fetch(LAMBDA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ask_dadi",
        question: questionText,
        dish_name: currentRecipe.dish_name,
        current_step: s.instruction
      })
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not reach Dadi");
    replyBox.textContent = "👵 Dadi: " + data.answer;
    speakText(data.answer);
  } catch (err) {
    replyBox.textContent = "Error: " + err.message;
    if (handsFreeActive) startWakeWordLoop();
  }
}

document.getElementById("askDadiBtn").onclick = function() {
  var inp = document.getElementById("askDadiInput");
  var q = inp.value.trim();
  if (!q) return;
  inp.value = "";
  handleCommandOrQuestion(q);
};

// Smooth Continuous Wake-Word Listener (No rapid mic on/off toggling!)
function startWakeWordLoop() {
if (!handsFreeActive || window.speechSynthesis.speaking || kitchenRecognition) return;
var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRec) return;
kitchenRecognition = new SpeechRec();
kitchenRecognition.lang = "en-IN";
kitchenRecognition.continuous = true;
kitchenRecognition.interimResults = true;
kitchenRecognition.onresult = function(e) {
var resItem = e.results.item(e.results.length - 1);
var transcript = resItem.item(0).transcript.trim();
var lower = transcript.toLowerCase();
document.getElementById("voiceHeard").textContent = 'Heard: "' + transcript + '"';
// Only execute once the spoken phrase is finalized
if (!resItem.isFinal) return;
var wakeRegex = /(hey|hi|ok|okay|listen|hello)\s*(dadi|daddy|daadi|dati|dady)/i;
if (wakeRegex.test(lower)) {
var commandAfterWake = transcript.replace(wakeRegex, "").replace(/^[,.\s]+/, "").trim();
if (commandAfterWake.length > 1) {
handleCommandOrQuestion(commandAfterWake);
} else {
wakeUpDadi("Haan beta, bolo? Main sun rahi hoon.");
}
return;
}
if (isAwakeForConversation && transcript.length > 1) {
handleCommandOrQuestion(transcript);
}
};
kitchenRecognition.onerror = function(e) {
if (e.error === "not-allowed") {
document.getElementById("voiceHeard").textContent = "Mic permission blocked in browser address bar.";
handsFreeActive = false;
}
};
kitchenRecognition.onend = function() {
kitchenRecognition = null;
if (handsFreeActive && !window.speechSynthesis.speaking) {
setTimeout(function() {
if (handsFreeActive && !window.speechSynthesis.speaking) {
startWakeWordLoop();
}
}, 400);
}
};
try { kitchenRecognition.start(); } catch (err) { kitchenRecognition = null; }
}

// 7. Auto-load Shared Recipe if Someone Opens ?id=xxxx Link
(async function loadSharedRecipeFromUrl() {
  var params = new URLSearchParams(window.location.search);
  var sharedId = params.get("id");
  if (!sharedId) return;

  var status = document.getElementById("statusMsg");
  status.textContent = "Loading shared family recipe #" + sharedId + " from DynamoDB...";
  status.classList.remove("hidden");

  try {
    var res = await fetch(LAMBDA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "get_recipe", recipe_id: sharedId })
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error || "Recipe not found");
    currentRecipe = data;
    renderRecipe(data);
    status.classList.add("hidden");
  } catch (err) {
    status.textContent = "Could not load shared recipe: " + err.message;
  }
})();
