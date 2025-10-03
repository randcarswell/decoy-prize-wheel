/*
 * script.js
 *
 * Implements the drawing and spinning behaviour for the Decoy prize wheel.
 * A custom canvas renderer draws the coloured wedges and central emblem only
 * once.  Subsequent spins simply rotate the canvas element via a CSS
 * transition.  When the rotation completes the script computes which
 * segment finished under the pointer and displays a modal with a QR code
 * that encodes the name of the prize.  The QR code is generated
 * client‑side via QRCode.js【854125265876342†L11-L30】.
 */

// Define the wheel wedges and their colours.  Colours alternate between
// lighter and darker browns to recall the original artwork's palette.
// Define the prize segments.  To accommodate the new list of prizes
// specified by the user there are 11 wedges.  Colours alternate
// between two shades of brown to maintain the original palette.
const segments = [
  { text: 'Free Putt Putt',     color: '#a77b2e' },
  { text: 'Decoy Koozie',       color: '#8b5f21' },
  { text: '$5 OFF',             color: '#a77b2e' },
  { text: 'Free Mac Balls',     color: '#8b5f21' },
  { text: 'BOGO Appetizer',     color: '#a77b2e' },
  { text: '$10 Miller Pitcher', color: '#8b5f21' },
  { text: 'Free Onion Rings',   color: '#a77b2e' },
  { text: '$10 OFF',            color: '#8b5f21' },
  { text: 'Decoy Koozie',       color: '#a77b2e' },
  { text: '$5 OFF',             color: '#8b5f21' },
  { text: 'Free Dessert',       color: '#a77b2e' }
];

// Internal state
// Track whether a spin is currently in progress so we don’t allow multiple
// spins at once.  We also keep a running rotation angle so that each spin
// continues from where the previous one left off.  These variables live
// outside of functions so they persist between spins.
let spinning = false;
let currentRotation = 0;

// Preload the Decoy logo so it draws correctly the first time.
const logoImg = new Image();
logoImg.src = 'decoy_logo.png';

// Once the DOM is ready and the duck has loaded, draw the wheel
document.addEventListener('DOMContentLoaded', () => {
  // draw the wheel once the duck image is ready; if the image
  // has already loaded (cached), the onload event will not fire so
  // call drawWheel immediately
  if (logoImg.complete) {
    drawWheel();
  } else {
    logoImg.onload = () => {
      drawWheel();
    };
  }
  // attach click handler to spin button
  const spinBtn = document.getElementById('spinButton');
  // If the wheel has already been spun on this device, disable the button
  if (localStorage.getItem('decoyWheelSpun') === 'true') {
    spinBtn.classList.add('disabled');
    spinBtn.textContent = 'Already Spun';
  } else {
    spinBtn.addEventListener('click', spinWheel);
  }
  // close modal handler
  document.getElementById('closeModal').addEventListener('click', () => {
    document.getElementById('modal').style.display = 'none';
  });

  // TEMPORARY TEST: after 1 second, show a test modal for the first
  // segment to verify that modals display correctly.  This will be
  // removed once functionality is confirmed.
  // setTimeout(() => {
  //   showResultModal(segments[0]);
  // }, 1000);
});

/**
 * Draws the wheel on the canvas.  Each wedge is drawn as an arc
 * section.  Text is placed along the bisector of each wedge and
 * rotated perpendicular to the radius for readability.
 */
function drawWheel() {
  const canvas = document.getElementById('wheelcanvas');
  const ctx    = canvas.getContext('2d');
  const cw     = canvas.width;
  const ch     = canvas.height;
  const cx     = cw / 2;
  const cy     = ch / 2;
  const outerRadius = cw / 2 - 10;
  const innerRadius = 80;
  const arc         = (2 * Math.PI) / segments.length;
  ctx.clearRect(0, 0, cw, ch);
  // Draw wedges
  for (let i = 0; i < segments.length; i++) {
    const startAngle = -Math.PI / 2 + i * arc;
    const endAngle   = startAngle + arc;
    // sector
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerRadius, startAngle, endAngle, false);
    ctx.closePath();
    ctx.fillStyle = segments[i].color;
    ctx.fill();
    // border line
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#5e3a10';
    ctx.stroke();
    // draw text
    const textAngle = startAngle + arc / 2;
    const textRadius = outerRadius - 60;
    ctx.save();
    ctx.translate(cx + Math.cos(textAngle) * textRadius, cy + Math.sin(textAngle) * textRadius);
    // rotate so that text is tangent to arc and readable
    ctx.rotate(textAngle + Math.PI / 2);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    wrapText(ctx, segments[i].text, 0, 0, 90, 16);
    ctx.restore();
  }
  // central disc
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, 0, 2 * Math.PI);
  ctx.closePath();
  ctx.fillStyle = '#fcf4df';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#5e3a10';
  ctx.stroke();
  // draw decoy logo centered within the disc.  Scale the image so that
  // its diagonal fits within the inner circle with a small margin.  This
  // uses the actual dimensions of the logo image and preserves the
  // aspect ratio.  A scaling factor of 0.9 is applied so the logo doesn’t
  // touch the border of the disc.
  if (logoImg.complete && logoImg.naturalWidth) {
    const maxDiameter = innerRadius * 2;
    const diag = Math.sqrt(logoImg.naturalWidth * logoImg.naturalWidth + logoImg.naturalHeight * logoImg.naturalHeight);
    const scale = (maxDiameter * 0.95) / diag;
    const logoWidth  = logoImg.naturalWidth  * scale;
    const logoHeight = logoImg.naturalHeight * scale;
    ctx.drawImage(logoImg, cx - logoWidth / 2, cy - logoHeight / 2, logoWidth, logoHeight);
  }
}

/**
 * Wraps text into multiple lines.  The function measures the width of
 * each word and automatically moves overflowing words onto the next
 * line based on a maximum width constraint.
 *
 * @param {CanvasRenderingContext2D} ctx – drawing context
 * @param {string} text – the text to wrap
 * @param {number} x – x‑coordinate of text origin
 * @param {number} y – y‑coordinate of text origin
 * @param {number} maxWidth – maximum width of a line
 * @param {number} lineHeight – height between lines
 */
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let offsetY = 0;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics  = ctx.measureText(testLine);
    const testWidth = metrics.width;
    if (testWidth > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, y + offsetY);
      line = words[n] + ' ';
      offsetY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, y + offsetY);
}

/**
 * Initiates a wheel spin.  A random target rotation is generated and a CSS
 * transform is applied to the canvas.  Once the transition completes
 * the winning segment is computed and a modal with a QR code is shown.
 */
function spinWheel() {
  // Prevent additional clicks while spinning
  if (spinning) return;
  spinning = true;
  const wheel = document.getElementById('wheelcanvas');
  // Determine the target rotation.  We add between 4 and 6 complete
  // revolutions plus a random extra angle so the stopping point is
  // unpredictable.  The target is relative to the starting position
  // stored in currentRotation.
  const fullSpins = Math.floor(Math.random() * 3) + 4; // 4–6 full spins
  const randomAngle = Math.random() * 360;
  const targetDelta = fullSpins * 360 + randomAngle;
  const duration = 6000; // animation length in milliseconds
  const startRotation = currentRotation;
  // Precalculate the final rotation and the winning segment index.  This
  // allows us to display the result after the animation completes even
  // if requestAnimationFrame callbacks are throttled.
  const finalAngle = startRotation + targetDelta;
  const normalized = ((finalAngle % 360) + 360) % 360;
  const segmentAngle = 360 / segments.length;
  const floorVal = Math.floor(normalized / segmentAngle);
  const winnerIndex = (segments.length - floorVal) % segments.length;

  // Easing function for a smooth deceleration.  We use an easeOutCubic
  // curve: f(t) = 1 - (1 - t)^3.
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  // Step function called by requestAnimationFrame.  It interpolates the
  // rotation angle over the duration and updates the canvas transform on
  // each frame.  We do not determine the winner here because it is
  // precomputed above.
  const startTime = performance.now();
  function animate(now) {
    const elapsed = now - startTime;
    const clamped = Math.min(elapsed, duration);
    const progress = clamped / duration;
    const eased = easeOutCubic(progress);
    const angle = startRotation + targetDelta * eased;
    wheel.style.transform = 'rotate(' + angle + 'deg)';
    if (clamped < duration) {
      requestAnimationFrame(animate);
    }
  }
  requestAnimationFrame(animate);

  // After the animation duration, finalise the rotation, update the
  // currentRotation state and show the result.  We add a small buffer
  // (200ms) to ensure the animation has completed before showing the
  // modal.
  setTimeout(() => {
    currentRotation = normalized;
    showResultModal(segments[winnerIndex]);
    spinning = false;
    // Mark that the wheel has been spun on this device and disable the spin button
    localStorage.setItem('decoyWheelSpun', 'true');
    const spinBtn = document.getElementById('spinButton');
    spinBtn.classList.add('disabled');
    spinBtn.textContent = 'Already Spun';
  }, duration + 200);
}

/**
 * Displays the modal with the prize name and generates a QR code
 * encoding that name.  The QR code library produces an image on
 * demand which is inserted into the container.
 *
 * @param {Object} segment – the segment object that was landed on
 */
function showResultModal(segment) {
  const modal = document.getElementById('modal');
  const nameSpan = document.getElementById('prizeName');
  const qrContainer = document.getElementById('qrCode');
  nameSpan.textContent = segment.text;
  qrContainer.innerHTML = '';
  // Generate a QR code image via Google's Chart API.  This
  // approach avoids needing a local QR code library and works over
  // simple image tags.  See: https://developers.google.com/chart/infographics/docs/qr_codes
  const qrImg = document.createElement('img');
  const qrData = encodeURIComponent('DECOY - ' + segment.text);
  qrImg.src = `https://chart.googleapis.com/chart?cht=qr&chs=200x200&chl=${qrData}`;
  qrImg.alt = segment.text;
  qrImg.width = 150;
  qrImg.height = 150;
  // If the QR code fails to load (for example when offline), hide the
  // image and display a fallback message so the user knows why the code
  // is missing.  Without this handler a broken image icon would be shown.
  qrImg.onerror = function() {
    // remove the broken image
    this.style.display = 'none';
    // insert a descriptive placeholder
    const msg = document.createElement('p');
    msg.textContent = 'QR code unavailable offline';
    msg.style.fontSize = '14px';
    msg.style.color = '#663d12';
    msg.style.marginTop = '20px';
    qrContainer.appendChild(msg);
  };
  qrContainer.appendChild(qrImg);
  modal.style.display = 'flex';
}