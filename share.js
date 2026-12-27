// SHARE: turns the end of a run into a picture that can be sent to friends.
// The picture is made on this device. Nothing is uploaded.
let scorePicture = null, claudeSaver = null;
// Inside a Claude preview, files are saved through its own "downloads" helper.
window.claude?.use?.("downloads").then((saver) => { claudeSaver = saver; }).catch(() => {});

function paintScore(photo, { points, metres, coins, place }) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1350 });
  const p = canvas.getContext("2d"), photoHeight = photo.height;
  p.drawImage(photo, 0, 0);
  p.fillStyle = "#8e1448"; p.fillRect(0, photoHeight, 1080, 550);
  p.fillStyle = "#ffc21a"; p.fillRect(0, photoHeight, 1080, 12);
  p.textAlign = "center";
  const write = (text, y, size, color) => {
    p.fillStyle = color;
    do { p.font = `800 ${size}px "Baloo 2", system-ui, sans-serif`; size -= 6; } while (p.measureText(text).width > 960);
    p.fillText(text, 540, y);
  };
  const number = (n) => n.toLocaleString("en-IN");
  write(number(points), 1035, 230, "#ffc21a");
  write(`points in ${place}`, 1112, 58, "#ffffff");
  write(`${number(metres)} m, ${number(coins)} ${coins === 1 ? "coin" : "coins"}`, 1185, 50, "#ffdca8");
  write("Can you beat me?", 1290, 66, "#ffffff");
  return canvas;
}

async function openShare() {
  const facts = { points: score(), metres: Math.floor(state.distance), coins: state.coinCount, place: PLACE_NAMES[save.place].replace("Indian", "the Indian").replace(/^(Beach|Night)/, (word) => `the ${word.toLowerCase()}`) };
  // Photograph him standing where the run ended, facing us
  const photo = scene3d.photo({ ...state, ...atStart(), screen: "menu", distance: state.distance }, 1080, 800);
  scene3d.show(state);
  const canvas = paintScore(photo, facts);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!blob || state.screen !== "crashed") return;
  const file = new File([blob], `endless-runner-${facts.points}.jpg`, { type: "image/jpeg" });
  scorePicture = { file, text: `I scored ${facts.points.toLocaleString("en-IN")} in ${facts.place}. Can you beat me?` };
  const image = byId("shareImage");
  if (image.src) URL.revokeObjectURL(image.src);
  image.src = URL.createObjectURL(blob);
  image.alt = `Score card: ${facts.points} points`;
  byId("shareSend").hidden = !navigator.canShare?.({ files: [file] });
  byId("shareNote").textContent = "";
  byId("shareBox").showModal();
}
// The phone's own share menu: WhatsApp, Instagram, mail and so on
async function sendPicture() {
  const { file, text } = scorePicture, message = { files: [file], text };
  if (onOwnSite()) message.text += ` ${location.origin}${location.pathname}`;
  try { await navigator.share(message); } catch (error) {
    if (error.name !== "AbortError") byId("shareNote").textContent = "Sharing is not allowed here. Save the picture instead.";
  }
}
async function savePicture() {
  const { file } = scorePicture, note = byId("shareNote");
  if (claudeSaver) {
    try { await claudeSaver.save({ filename: file.name, data: file }); note.textContent = "Picture saved"; } catch (error) {
      note.textContent = error.code === "declined" ? "" : "Could not save here. Press and hold the picture, or right-click it.";
    }
    return;
  }
  const link = Object.assign(document.createElement("a"), { href: byId("shareImage").src, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
}
