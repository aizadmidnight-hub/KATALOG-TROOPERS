const config = window.SITE_CONFIG ?? {};
const catalog = window.CATALOG;
const designs = catalog?.designs ?? [];

const productGrid = document.querySelector("#product-grid");
const productTemplate = document.querySelector("#product-template");
const catalogStatus = document.querySelector("#catalog-status");
const search = document.querySelector("#search");
const dialog = document.querySelector("#design-dialog");
const dialogTitle = document.querySelector("#design-title");
const dialogImage = document.querySelector("#design-image");
const sampleTag = document.querySelector("#design-sample");
const whatsappLink = document.querySelector("#whatsapp-link");
const dialogNote = document.querySelector("#dialog-note");
const typeOptions = document.querySelector("#shirt-type-options");
const SHIRT_TYPES = [
  { id: "collar-short-sleeve", label: "Collar Short Sleeve" },
  { id: "collar-long-sleeve", label: "Collar Long Sleeve" },
  { id: "round-neck-short-sleeve", label: "Round Neck Short Sleeve" },
  { id: "round-neck-long-sleeve", label: "Round Neck Long Sleeve" },
];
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

function designVariants(design) {
  const variants = SHIRT_TYPES.flatMap((type) => {
    const image = design.variants?.[type.id];
    return image ? [{ ...type, image }] : [];
  });
  return variants.length ? variants : [{ ...SHIRT_TYPES[0], image: design.image }];
}

function selectShirtType(design, variant) {
  dialog.dataset.shirtType = variant.label;
  dialogImage.src = variant.image;
  dialogImage.alt = design.name + " – " + variant.label;

  for (const button of typeOptions.children) {
    button.setAttribute("aria-pressed", String(button.dataset.shirtType === variant.id));
  }

  const imageUrl = new URL(variant.image, document.baseURI);
  const onPublicWebsite = imageUrl.protocol === "https:";
  whatsappLink.hidden = true;
  whatsappLink.removeAttribute("href");
  dialogNote.hidden = false;

  if (!validPhone) {
    dialogNote.textContent = "Nombor WhatsApp Customer Service belum ditetapkan.";
  } else if (!onPublicWebsite) {
    dialogNote.textContent = "Butang WhatsApp tersedia apabila katalog dibuka melalui pautan HTTPS.";
  } else {
    const message = `Hi, saya berminat dengan design ini.\n\nJOB NAME : ${design.name}\nJENIS BAJU : ${variant.label}\nGambar: ${imageUrl.href}`;
    whatsappLink.href = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    whatsappLink.hidden = false;
    dialogNote.hidden = true;
  }
}

function showDesign(design, preferredType) {
  dialogTitle.textContent = design.name;
  sampleTag.hidden = !design.example;

  const available = designVariants(design);
  const initial = available.find((variant) => variant.id === preferredType) ?? available[0];
  const buttons = SHIRT_TYPES.map((type) => {
    const variant = available.find((item) => item.id === type.id);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "shirt-type";
    button.dataset.shirtType = type.id;
    button.textContent = type.label;
    button.disabled = !variant;
    if (variant) {
      button.addEventListener("click", () => selectShirtType(design, variant));
    } else {
      button.title = "Gambar belum dimuat naik";
      button.setAttribute("aria-label", type.label + " — gambar belum tersedia");
    }
    return button;
  });
  typeOptions.replaceChildren(...buttons);
  selectShirtType(design, initial);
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

const heroLogo = document.querySelector("#hero-logo");
const heroLogoImage = document.querySelector("#hero-logo-image");
heroLogoImage.addEventListener("load", () => { heroLogo.hidden = false; }, { once: true });
heroLogoImage.src = config.heroLogo || "assets/hero-logo.png";

search.closest(".search").hidden = designs.length < 2;
search.addEventListener("input", () => renderDesigns(search.value.trim().toLowerCase()));

document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});

renderDesigns();
