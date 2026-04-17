const recordBtn = document.getElementById('recordBtn');
const statusEl = document.getElementById('status');
const memoListEl = document.getElementById('memoList');
const memoTitleEl = document.getElementById('memoTitle');
const liveTranscriptEl = document.getElementById('liveTranscript');
const enableTranscriptionEl = document.getElementById('enableTranscription');
const languageEl = document.getElementById('language');
const memoItemTemplate = document.getElementById('memoItemTemplate');

let mediaRecorder;
let stream;
let audioChunks = [];
let isRecording = false;
let finalTranscript = '';
let recognition;

const STORAGE_KEY = 'voice-memos-v1';
const memos = loadMemos();
renderMemos();
initSpeechRecognition();

recordBtn.addEventListener('click', toggleRecording);

async function toggleRecording() {
  if (!isRecording) {
    await startRecording();
  } else {
    stopRecording();
  }
}

async function startRecording() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    finalTranscript = '';
    liveTranscriptEl.value = '';

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) audioChunks.push(event.data);
    };

    mediaRecorder.onstop = async () => {
      const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
      const audioDataUrl = await blobToDataUrl(audioBlob);

      const memo = {
        id: crypto.randomUUID(),
        title: memoTitleEl.value.trim() || `Memo ${new Date().toLocaleString()}`,
        transcript: finalTranscript.trim(),
        audioDataUrl,
        createdAt: new Date().toISOString(),
      };

      memos.unshift(memo);
      saveMemos();
      renderMemos();
      memoTitleEl.value = '';
      statusEl.textContent = 'Saved memo';
    };

    mediaRecorder.start();
    isRecording = true;
    recordBtn.textContent = 'Stop Recording';
    statusEl.textContent = 'Recording...';

    if (enableTranscriptionEl.checked) {
      startTranscription();
    }
  } catch (error) {
    statusEl.textContent = 'Microphone access denied/unavailable';
    console.error(error);
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }

  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    stream = null;
  }

  stopTranscription();
  isRecording = false;
  recordBtn.textContent = 'Start Recording';
}

function initSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    enableTranscriptionEl.checked = false;
    enableTranscriptionEl.disabled = true;
    enableTranscriptionEl.parentElement.title = 'Speech recognition is not supported by this browser.';
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = languageEl.value;

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const text = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += `${text} `;
      } else {
        interim += text;
      }
    }
    liveTranscriptEl.value = `${finalTranscript}${interim}`.trim();
  };

  recognition.onerror = () => {
    statusEl.textContent = 'Transcription error';
  };
}

function startTranscription() {
  if (!recognition) return;
  recognition.lang = languageEl.value;
  recognition.start();
}

function stopTranscription() {
  if (!recognition) return;
  recognition.stop();
}

function renderMemos() {
  memoListEl.innerHTML = '';

  if (!memos.length) {
    memoListEl.innerHTML = '<li>No memos yet. Record your first memo.</li>';
    return;
  }

  memos.forEach((memo) => {
    const node = memoItemTemplate.content.cloneNode(true);
    node.querySelector('.memo-title').textContent = memo.title;
    node.querySelector('.memo-meta').textContent = new Date(memo.createdAt).toLocaleString();
    node.querySelector('.memo-text').textContent = memo.transcript || '(No transcript saved)';

    const audio = node.querySelector('audio');
    audio.src = memo.audioDataUrl;

    const downloadLink = node.querySelector('a');
    downloadLink.href = memo.audioDataUrl;
    downloadLink.download = `${memo.title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'memo'}.webm`;

    const deleteBtn = node.querySelector('button');
    deleteBtn.addEventListener('click', () => {
      const index = memos.findIndex((item) => item.id === memo.id);
      if (index !== -1) {
        memos.splice(index, 1);
        saveMemos();
        renderMemos();
      }
    });

    memoListEl.appendChild(node);
  });
}

function loadMemos() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveMemos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(memos));
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
