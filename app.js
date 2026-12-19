import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const config = window.APP_CONFIG || {};
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.supabaseUrl || '') && !!config.supabaseAnonKey && !String(config.supabaseAnonKey).includes('YOUR_');
const supabase = configured ? createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const $ = (selector) => document.querySelector(selector);
const grid = $('#listingGrid');
const toastNode = $('#toast');
let session = null;
let activeCategory = 'Toutes';
let toastTimer;
const formatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

function toast(message, error = false) {
  toastNode.textContent = message;
  toastNode.classList.toggle('error', error);
  toastNode.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastNode.classList.remove('show'), 3600);
}
function escapeLike(value) { return value.replace(/[\\%_,]/g, '\\$&').slice(0, 80); }
function setAccountLabel() { $('#accountButton').textContent = session ? 'Mon compte · Déconnexion' : 'Se connecter'; }
function errorMessage(error) {
  const message = error?.message || 'Une erreur inattendue est survenue.';
  if (/fetch|network|failed to fetch/i.test(message)) return 'Connexion au service impossible. Vérifiez votre connexion et la configuration Supabase.';
  if (/row-level security|permission denied/i.test(message)) return 'Action refusée par les règles de sécurité. Vérifiez le schéma et les politiques Supabase.';
  if (/email not confirmed/i.test(message)) return 'Confirmez votre adresse e-mail avant de vous connecter.';
  return message;
}
function makeNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function imageUrl(path) {
  if (!path || !supabase) return '';
  return supabase.storage.from('listing-images').getPublicUrl(path).data.publicUrl;
}

function makeCard(item, favoriteIds) {
  const card = makeNode('article', 'card');
  const photo = makeNode('div', 'photo');
  const fallback = makeNode('div', 'image-fallback', '✳');
  photo.append(fallback);
  const url = imageUrl(item.image_path);
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = item.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => img.remove(), { once: true });
    photo.append(img);
  }
  if (item.created_at && Date.now() - new Date(item.created_at).getTime() < 7 * 86400000) photo.append(makeNode('span', 'badge', 'Nouveau'));
  const heart = makeNode('button', `heart${favoriteIds.has(item.id) ? ' saved' : ''}`, favoriteIds.has(item.id) ? '♥' : '♡');
  heart.type = 'button';
  heart.setAttribute('aria-label', favoriteIds.has(item.id) ? 'Retirer des favoris' : 'Ajouter aux favoris');
  heart.setAttribute('aria-pressed', String(favoriteIds.has(item.id)));
  heart.addEventListener('click', () => toggleFavorite(item.id, heart, favoriteIds));
  photo.append(heart);
  const body = makeNode('div', 'card-body');
  body.append(makeNode('h3', 'card-title', item.title));
  const meta = makeNode('div', 'card-meta');
  meta.append(makeNode('span', '', item.city), makeNode('span', 'dot'), makeNode('span', '', item.category));
  body.append(meta);
  const bottom = makeNode('div', 'card-bottom');
  bottom.append(makeNode('span', 'price', `${formatter.format(Number(item.price))} €`), makeNode('span', 'condition', 'Seconde main'));
  body.append(bottom);
  card.append(photo, body);
  return card;
}

async function loadListings() {
  if (!supabase) {
    $('#resultCount').textContent = 'Configuration nécessaire';
    grid.replaceChildren();
    const box = makeNode('div', 'error-box');
    box.append(makeNode('strong', '', 'Connectez votre projet Supabase'), document.createTextNode('Copiez les identifiants de votre projet dans config.js, puis exécutez supabase/schema.sql. Les annonces publiées apparaîtront ici.'));
    grid.append(box);
    return;
  }
  $('#resultCount').textContent = 'Chargement des annonces…';
  const query = $('#searchInput').value.trim();
  const city = $('#locationInput').value.trim();
  let request = supabase.from('listings').select('id,title,description,category,price,city,image_path,created_at').eq('status', 'published').order('created_at', { ascending: false }).limit(100);
  if (activeCategory !== 'Toutes') request = request.eq('category', activeCategory);
  if (query) request = request.ilike('title', `%${escapeLike(query)}%`);
  if (city) request = request.ilike('city', `%${escapeLike(city)}%`);
  const sort = $('#sortSelect').value;
  if (sort === 'low') request = request.order('price', { ascending: true });
  if (sort === 'high') request = request.order('price', { ascending: false });
  const { data, error } = await request;
  if (error) {
    $('#resultCount').textContent = 'Chargement impossible';
    grid.replaceChildren();
    const box = makeNode('div', 'error-box');
    box.append(makeNode('strong', '', 'Impossible de charger les annonces'), document.createTextNode(errorMessage(error)));
    grid.append(box);
    return;
  }
  const favoriteIds = new Set();
  if (session) {
    const { data: favorites } = await supabase.from('favorites').select('listing_id').eq('user_id', session.user.id);
    for (const favorite of favorites || []) favoriteIds.add(favorite.listing_id);
  }
  $('#resultCount').textContent = `${data.length} annonce${data.length > 1 ? 's' : ''} à découvrir`;
  grid.replaceChildren();
  if (!data.length) {
    const empty = makeNode('div', 'empty');
    empty.append(makeNode('strong', '', 'Aucune annonce pour le moment'), document.createTextNode('Essayez un autre mot-clé ou revenez bientôt découvrir de nouvelles trouvailles.'));
    grid.append(empty);
    return;
  }
  for (const item of data) grid.append(makeCard(item, favoriteIds));
}

async function toggleFavorite(listingId, button, favoriteIds) {
  if (!session) { $('#accountDialog').showModal(); return; }
  button.disabled = true;
  const exists = favoriteIds.has(listingId);
  const result = exists
    ? await supabase.from('favorites').delete().eq('listing_id', listingId).eq('user_id', session.user.id)
    : await supabase.from('favorites').insert({ listing_id: listingId, user_id: session.user.id });
  button.disabled = false;
  if (result.error) { toast(errorMessage(result.error), true); return; }
  exists ? favoriteIds.delete(listingId) : favoriteIds.add(listingId);
  button.classList.toggle('saved', !exists);
  button.textContent = exists ? '♡' : '♥';
  button.setAttribute('aria-pressed', String(!exists));
  button.setAttribute('aria-label', exists ? 'Ajouter aux favoris' : 'Retirer des favoris');
}

$('#searchForm').addEventListener('submit', (event) => { event.preventDefault(); loadListings(); });
let searchTimer;
$('#searchInput').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadListings, 300); });
$('#locationInput').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadListings, 300); });
$('#sortSelect').addEventListener('change', loadListings);
document.querySelectorAll('.category').forEach((button) => button.addEventListener('click', () => {
  document.querySelector('.category.active')?.classList.remove('active');
  button.classList.add('active');
  activeCategory = button.dataset.category;
  loadListings();
}));

$('#mobileMenu').addEventListener('click', () => {
  const nav = document.querySelector('.navlinks');
  nav.classList.toggle('open');
  $('#mobileMenu').setAttribute('aria-expanded', String(nav.classList.contains('open')));
});
document.querySelectorAll('.navlinks a').forEach((link) => link.addEventListener('click', () => document.querySelector('.navlinks').classList.remove('open')));

$('#accountButton').addEventListener('click', async () => {
  if (session) {
    const { error } = await supabase.auth.signOut();
    if (error) toast(errorMessage(error), true);
    else toast('Vous êtes déconnecté·e.');
  } else if (supabase) $('#accountDialog').showModal();
  else toast('Configurez Supabase dans config.js pour activer les comptes.', true);
});
$('#authForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) return;
  const button = event.submitter;
  button.disabled = true;
  const { error } = await supabase.auth.signInWithPassword({ email: $('#authEmail').value.trim(), password: $('#authPassword').value });
  button.disabled = false;
  if (error) { toast(errorMessage(error), true); return; }
  $('#accountDialog').close();
  toast('Connexion réussie.');
});
$('#signUpButton').addEventListener('click', async () => {
  if (!supabase) return;
  const button = $('#signUpButton');
  button.disabled = true;
  const { data, error } = await supabase.auth.signUp({ email: $('#authEmail').value.trim(), password: $('#authPassword').value });
  button.disabled = false;
  if (error) { toast(errorMessage(error), true); return; }
  if (data.session) $('#accountDialog').close();
  toast(data.session ? 'Votre compte est créé.' : 'Compte créé. Consultez votre e-mail pour confirmer votre adresse.');
});

$('#openListing').addEventListener('click', () => {
  if (!supabase) { toast('Configurez Supabase dans config.js pour publier une annonce.', true); return; }
  if (!session) { $('#accountDialog').showModal(); toast('Connectez-vous pour publier une annonce.'); return; }
  $('#listingDialog').showModal();
});
$('#listingForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!session || !supabase) return;
  const submit = event.submitter;
  submit.disabled = true;
  submit.textContent = 'Publication…';
  let imagePath = null;
  const file = $('#itemImage').files[0];
  if (file) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast('Choisissez une image JPEG, PNG, WebP ou AVIF de 5 Mo maximum.', true);
      submit.disabled = false; submit.textContent = 'Publier l’annonce'; return;
    }
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]/g, '-').slice(-80) || 'photo';
    imagePath = `${session.user.id}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from('listing-images').upload(imagePath, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      toast(errorMessage(uploadError), true);
      submit.disabled = false; submit.textContent = 'Publier l’annonce'; return;
    }
  }
  const listing = {
    seller_id: session.user.id,
    title: $('#itemTitle').value.trim(),
    description: $('#itemDescription').value.trim(),
    category: $('#itemCategory').value,
    price: Number($('#itemPrice').value),
    city: $('#itemCity').value.trim(),
    image_path: imagePath,
    status: 'published'
  };
  const { error } = await supabase.from('listings').insert(listing);
  if (error) {
    if (imagePath) await supabase.storage.from('listing-images').remove([imagePath]);
    toast(errorMessage(error), true);
    submit.disabled = false; submit.textContent = 'Publier l’annonce'; return;
  }
  $('#listingDialog').close();
  event.target.reset();
  submit.disabled = false; submit.textContent = 'Publier l’annonce';
  toast('Votre annonce est en ligne.');
  await loadListings();
  $('#annonces').scrollIntoView({ behavior: 'smooth' });
});

if (supabase) {
  const { data } = await supabase.auth.getSession();
  session = data.session;
  supabase.auth.onAuthStateChange((_event, nextSession) => {
    session = nextSession;
    setAccountLabel();
    loadListings();
  });
} else {
  $('#accountButton').disabled = true;
}
setAccountLabel();
await loadListings();
