/* ── 작품 데이터 ── */
const WORKS = [
  { num: '01', title: 'WORK TITLE ONE',   desc: '작품 소개를 여기에 입력하세요.', video: 'assets/%EC%BD%94%EC%82%AD.mp4', delay: '0s',    top: '14%' },
  { num: '02', title: 'WORK TITLE TWO',   desc: '작품 소개를 여기에 입력하세요.', video: 'assets/work02.mp4', delay: '0.15s', top: '34%' },
  { num: '03', title: 'WORK TITLE THREE', desc: '작품 소개를 여기에 입력하세요.', video: 'assets/work03.mp4', delay: '0.3s',  top: '54%' },
  { num: '04', title: 'WORK TITLE FOUR',  desc: '작품 소개를 여기에 입력하세요.', video: 'assets/work04.mp4', delay: '0.45s', top: '74%' },
];

/* ── 요소 참조 ── */
const keyCard    = document.getElementById('keyCard');
const rcVideo    = document.getElementById('rcVideo');
const rcOverlay  = document.getElementById('rcOverlay');
const checkInBtn = document.getElementById('checkInBtn');
const keysLayer  = document.getElementById('keysLayer');
const bgm        = document.getElementById('bgm');
const soundBtn   = document.getElementById('soundBtn');
const soundSlider = document.getElementById('soundSlider');
const restartBtn = document.getElementById('restartBtn');
const popup      = document.getElementById('popup');
const popupClose = document.getElementById('popupClose');
const popupVideo = document.getElementById('popupVideo');
const popupPlay  = document.getElementById('popupPlay');
const popupSeek  = document.getElementById('popupSeek');
const popupNum   = document.getElementById('popupNum');
const popupTitle = document.getElementById('popupTitle');
const popupDesc  = document.getElementById('popupDesc');

/* ── 키 생성 ── */
WORKS.forEach((work, i) => {
  const item = document.createElement('div');
  item.className = 'key-item';
  item.style.top = work.top;
  item.style.setProperty('--delay', work.delay);

  item.innerHTML = `
    <div class="key-visual">
      <img class="key-img" src="assets/key0${i + 1}.png" alt="key ${work.num}">
      <div class="key-css">
        <div class="key-fob diamond">
          <span class="fob-ring"></span>
          <span class="fob-tag"></span>
          <span class="fob-num">${work.num}</span>
          <span class="fob-key">
            <span class="fob-key-bow">
              <span class="bow-leaf bow-leaf--tl"></span>
              <span class="bow-leaf bow-leaf--tr"></span>
              <span class="bow-leaf bow-leaf--bl"></span>
              <span class="bow-leaf bow-leaf--br"></span>
            </span>
          </span>
        </div>
      </div>
    </div>
    <span class="key-label">${work.title}</span>
  `;

  const img = item.querySelector('.key-img');
  const css = item.querySelector('.key-css');
  img.addEventListener('load',  () => { css.style.display = 'none'; });
  img.addEventListener('error', () => { img.style.display = 'none'; });

  item.addEventListener('click', () => openPopup(i));
  keysLayer.appendChild(item);
});

/* ── 소리 조절 (배경음악 + 영상 음성 통합) ──
   슬라이더 하나로 rcVideo와 bgm의 볼륨을 함께 제어.
   각 트랙의 상대적 비중(MIX)은 유지하면서 마스터 값에 곱해서 적용. */
const VOICE_MIX = 0.7;  // 영상 음성 비중
const BGM_MIX   = 1.0;  // 배경음악 비중
let masterVolume = 0.85;

function applyVolume(v) {
  masterVolume = v;
  const muted = v === 0;
  rcVideo.volume = v * VOICE_MIX;
  bgm.volume     = v * BGM_MIX;
  rcVideo.muted  = muted;
  bgm.muted      = muted;
  soundBtn.classList.toggle('muted', muted);
  soundBtn.textContent = muted ? 'MUTED' : 'SOUND';
}

soundSlider.addEventListener('input', () => {
  applyVolume(parseFloat(soundSlider.value));
});

soundBtn.addEventListener('click', () => {
  if (masterVolume > 0) {
    soundSlider.dataset.prev = String(masterVolume);
    soundSlider.value = '0';
    applyVolume(0);
  } else {
    const prev = parseFloat(soundSlider.dataset.prev || '0.85');
    soundSlider.value = String(prev);
    applyVolume(prev);
  }
});

soundSlider.value = String(masterVolume);
applyVolume(masterVolume);

/* 팝업 영상 음량 비중 + 배경음악 ↔ 팝업 영상 디졸브(크로스페이드) 전환 */
const POPUP_MIX     = 1.0;
const CROSSFADE_MS  = 650;

function fadeVolume(el, to, duration, onDone) {
  if (el._fadeRAF) cancelAnimationFrame(el._fadeRAF);
  const from  = el.volume;
  const start = performance.now();
  function tick(now) {
    const t = Math.min((now - start) / duration, 1);
    el.volume = from + (to - from) * t;
    if (t < 1) {
      el._fadeRAF = requestAnimationFrame(tick);
    } else {
      el._fadeRAF = null;
      if (onDone) onDone();
    }
  }
  el._fadeRAF = requestAnimationFrame(tick);
}

/* ── 배경음악: 사이트 진입 시점부터 재생 ──
   브라우저가 소리 자동재생을 막으면, 페이지에 닿는 첫 동작(클릭/스크롤/키 등)에서
   바로 재생을 시작해 사실상 "들어가자마자" 흐르는 것처럼 동작하게 함 */
const BGM_SKIP_INTRO = 1.4; // 음원 앞부분 공백 건너뛰기 (초)
let bgmStarted  = false; // 재생이 실제로 시작된 상태
let bgmStarting = false; // play() 응답을 기다리는 중 (중복 호출 방지)
let bgmSeeked   = false; // 인트로 건너뛰기 탐색을 미리 끝냈는지

/* 탐색(seek)은 재생 시작 시점이 아니라 메타데이터 로드 시점에 미리 끝내 둬서,
   사용자가 처음 상호작용했을 때 곧바로 재생되도록 함 (탐색 버퍼링 지연 제거) */
function prepBgmSeek() {
  if (bgmSeeked || bgm.readyState < 1) return;
  bgm.currentTime = BGM_SKIP_INTRO;
  bgmSeeked = true;
}
bgm.addEventListener('loadedmetadata', prepBgmSeek);
prepBgmSeek();

function startBgm() {
  if (bgmStarted || bgmStarting) return;
  bgmStarting = true;
  prepBgmSeek();
  bgm.play()
    .then(() => {
      bgmStarted  = true;
      bgmStarting = false;
      earlyStartEvents.forEach(evt => document.removeEventListener(evt, startBgm));
    })
    .catch(() => {
      /* 자동재생 차단 — 다음 사용자 동작에서 다시 시도 */
      bgmStarting = false;
    });
}

startBgm();

const earlyStartEvents = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
earlyStartEvents.forEach(evt => document.addEventListener(evt, startBgm));

/* ── CHECK IN ── */
checkInBtn.addEventListener('click', () => {
  rcVideo.play();
  rcVideo.classList.add('unblurred');
  rcOverlay.classList.add('hidden');
  restartBtn.classList.add('visible');

  startBgm();
});

/* ── 영상 종료 → 키 등장 ── */
rcVideo.addEventListener('ended', () => {
  keysLayer.classList.add('visible');
  keyCard.classList.add('keys-active');
  const items = keysLayer.querySelectorAll('.key-item');
  items.forEach(item => item.classList.add('pop'));
});

/* ── 처음으로 돌아가기 ── */
restartBtn.addEventListener('click', () => {
  closePopup();

  rcVideo.pause();
  rcVideo.currentTime = 0;
  rcVideo.classList.remove('unblurred');
  rcOverlay.classList.remove('hidden');
  restartBtn.classList.remove('visible');

  keysLayer.classList.remove('visible');
  keyCard.classList.remove('keys-active');
  keysLayer.querySelectorAll('.key-item').forEach(item => item.classList.remove('pop'));
});

/* ── 팝업 열기 (배경음악은 디졸브로 꺼지고, 팝업 영상이 교차되며 페이드인) ── */
function openPopup(index) {
  const work = WORKS[index];
  popupNum.textContent   = work.num;
  popupTitle.textContent = work.title;
  popupDesc.textContent  = work.desc;
  popupVideo.src         = work.video;
  popupVideo.volume      = 0;
  popupVideo.muted       = false;
  popupSeek.value        = 0;
  popupVideo.play();
  popup.classList.add('open');

  fadeVolume(bgm, 0, CROSSFADE_MS, () => { bgm.muted = true; });
  fadeVolume(popupVideo, masterVolume * POPUP_MIX, CROSSFADE_MS);
}

/* ── 팝업 닫기 (팝업 영상은 디졸브로 꺼지고, 배경음악이 다시 페이드인) ── */
function closePopup() {
  popup.classList.remove('open');

  fadeVolume(popupVideo, 0, CROSSFADE_MS);

  bgm.muted = (masterVolume === 0);
  if (bgm.paused) bgm.play().catch(() => {});
  fadeVolume(bgm, masterVolume * BGM_MIX, CROSSFADE_MS, () => {
    bgm.muted = (masterVolume === 0);
  });

  setTimeout(() => {
    popupVideo.pause();
    popupVideo.src = '';
    /* 안전망: 페이드가 끊기더라도 최종 음량을 정확히 맞춰줌 */
    bgm.volume = masterVolume * BGM_MIX;
  }, CROSSFADE_MS);
}

/* ── 팝업 영상: 재생/정지 + 타임라인 (커스텀 컨트롤) ── */
function updatePopupPlayIcon() {
  popupPlay.textContent = popupVideo.paused ? '▶' : '❚❚';
}

popupPlay.addEventListener('click', () => {
  if (popupVideo.paused) popupVideo.play();
  else popupVideo.pause();
});

popupVideo.addEventListener('play',  updatePopupPlayIcon);
popupVideo.addEventListener('pause', updatePopupPlayIcon);

/* 드래그 중에는 timeupdate가 슬라이더 값을 되돌리지 못하게 막아서
   앞/뒤 어느 방향으로든 자유롭게 이동할 수 있도록 함 */
let popupSeeking = false;

popupSeek.addEventListener('pointerdown', () => { popupSeeking = true; });
popupSeek.addEventListener('pointerup',   () => { popupSeeking = false; });

popupVideo.addEventListener('timeupdate', () => {
  if (popupSeeking) return;
  if (popupVideo.duration) {
    popupSeek.value = (popupVideo.currentTime / popupVideo.duration) * 100;
  }
});

popupSeek.addEventListener('input', () => {
  if (popupVideo.duration) {
    popupVideo.currentTime = (popupSeek.value / 100) * popupVideo.duration;
  }
});

popupClose.addEventListener('click', closePopup);
popup.addEventListener('click', (e) => {
  if (e.target === popup) closePopup();
});
