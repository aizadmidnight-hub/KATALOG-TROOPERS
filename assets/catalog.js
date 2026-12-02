const config = window.SITE_CONFIG ?? {};
const catalog = window.CATALOG;
const designs = catalog?.designs ?? [];

const productGrid = document.querySelector("#product-grid");
const productTemplate = document.querySelector("#product-template");
const catalogStatus = document.querySelector("#catalog-status");
const search = document.querySelector("#search");
const hero = document.querySelector("#hero-feature");
const dialog = document.querySelector("#design-dialog");
const dialogTitle = document.querySelector("#design-title");
const dialogImage = document.querySelector("#design-image");
const sampleTag = document.querySelector("#design-sample");
const whatsappLink = document.querySelector("#whatsapp-link");
const dialogNote = document.querySelector("#dialog-note");
const phone = String(config.whatsappNumber ?? "").trim();
const validPhone = /^[1-9]\d{6,14}$/.test(phone);

const shopName = config.shopName?.trim() || "Katalog Baju";
document.querySelector("#brand-name").textContent = shopName;
document.title = shopName;

if (catalog?.logo) {
  const logo = document.querySelector("#brand-logo");
  logo.addEventListener("load", () => {
    logo.hidden = false;
    document.querySelector("#brand-mark").hidden = true;
  }, { once: true });
  logo.src = catalog.logo;
}

function showDesign(design) {
  dialogTitle.textContent = design.name;
  dialogImage.src = design.image;
  dialogImage.alt = design.name;
  sampleTag.hidden = !design.example;

  const imageUrl = new URL(design.image, document.baseURI);
  const onPublicWebsite = imageUrl.protocol === "https:";
  whatsappLink.hidden = true;
  whatsappLink.removeAttribute("href");
  dialogNote.hidden = false;

  if (!validPhone) {
    dialogNote.textContent = "Nombor WhatsApp Customer Service belum ditetapkan.";
  } else if (!onPublicWebsite) {
    dialogNote.textContent = "Butang WhatsApp tersedia apabila katalog dibuka melalui pautan HTTPS.";
  } else {
    const message = `Hi, saya berminat dengan design ini.\n\nJOB NAME : ${design.name}\nGambar: ${imageUrl.href}`;
    whatsappLink.href = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    whatsappLink.hidden = false;
    dialogNote.hidden = true;
  }

  dialog.showModal();
}

function renderDesigns(query = "") {
  const filtered = designs.filter((design) => design.name.toLowerCase().includes(query));
  const cards = document.createDocumentFragment();

  for (const design of filtered) {
    const card = productTemplate.content.firstElementChild.cloneNode(true);
    card.querySelector("img").src = design.image;
    card.querySelector(".product-name").textContent = design.name;
    card.querySelector(".sample-tag").hidden = !design.example;
    card.addEventListener("click", () => showDesign(design));
    cards.append(card);
  }

  productGrid.replaceChildren(cards);
  catalogStatus.hidden = filtered.length > 0;
  if (!catalog) {
    catalogStatus.textContent = "Katalog tak dapat dimuatkan.";
  } else if (!designs.length) {
    catalogStatus.textContent = "Belum ada design dalam katalog.";
  } else {
    catalogStatus.textContent = "Tiada design sepadan dengan carian awak.";
  }
}

const featured = designs[0];
if (featured) {
  document.querySelector("#hero-image").src = featured.image;
  document.querySelector("#hero-name").textContent = featured.name;
  document.querySelector("#hero-sample").hidden = !featured.example;
  hero.setAttribute("aria-label", `Lihat design ${featured.name}`);
  hero.addEventListener("click", () => showDesign(featured));
  hero.hidden = false;
}

search.closest(".search").hidden = designs.length < 2;
search.addEventListener("input", () => renderDesigns(search.value.trim().toLowerCase()));

document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});

renderDesigns();
