// -------------------------------------------------------------------
// Firebase Config & Init
// -------------------------------------------------------------------
const firebaseConfig = {
  apiKey: "AIzaSyCKBmPx_pK3tvux4oxOFQWrDBHiDhdu1yk",
  authDomain: "tourism-1287f.firebaseapp.com",
  projectId: "tourism-1287f",
  storageBucket: "tourism-1287f.firebasestorage.app",
  messagingSenderId: "148926509380",
  appId: "1:148926509380:web:2198f62fe0c1db78ede711"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// -------------------------------------------------------------------
// Helper Utilities
// -------------------------------------------------------------------
const $  = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

// Mobile burger menu
const burger = $('#burger');
if (burger) {
  burger.addEventListener('click', () => {
    const nav = $('.nav');
    if (!nav) return;
    const isOpen = nav.style.display === 'flex';
    nav.style.display = isOpen ? '' : 'flex';
    nav.style.flexDirection = 'column';
    nav.style.gap = '10px';
    nav.classList.toggle('glass', !isOpen);
    nav.classList.toggle('elevate', !isOpen);
  });
}

// Footer year
$('#year')?.setAttribute('textContent', new Date().getFullYear());

// Lazy load images
const lazyObserver = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      const img = e.target;
      const src = img.dataset.src;
      if (src) {
        img.src = src;
        img.removeAttribute('data-src');
      }
      lazyObserver.unobserve(img);
    }
  });
}, { rootMargin: '200px 0px' });

function lazyImg(el) { if (el) lazyObserver.observe(el); }

// -------------------------------------------------------------------
// Listing Normalization & Template
// -------------------------------------------------------------------
function normalizeListing(p) {
  return {
    id: p.id || p.id,
    title: p.title || 'Untitled',
    place: p.place || p.location || 'Unknown',
    price: Number(p.price) || 0,
    rating: Number(p.rating) || 4.8,
    img: p.image || p.img || '/static/img/placeholder.jpg',
    owner_id: p.owner_id
  };
}

function cardTemplate(p) {
  return `<a class="card" href="/details.html?id=${p.id}">
    <div class="media"><img data-src="${p.img}" alt="${p.title}" loading="lazy"></div>
    <div class="content">
      <div style="display:flex; justify-content:space-between; align-items:center">
        <strong>${p.title}</strong>
        <span>Rating: ${p.rating}</span>
      </div>
      <div class="muted">${p.place}</div>
      <div class="muted">$${p.price}/night</div>
    </div>
  </a>`;
}

// -------------------------------------------------------------------
// Firestore Helpers
// -------------------------------------------------------------------
async function getListings() {
  const snap = await db.collection('listings').orderBy('created_at', 'desc').get();
  return snap.empty ? [] : snap.docs.map(d => normalizeListing(d.data()));
}

async function createListing(payload) {
  const ref = db.collection('listings').doc();
  const newDoc = { ...payload, id: ref.id, created_at: firebase.firestore.FieldValue.serverTimestamp() };
  await ref.set(newDoc);
  return newDoc;
}

async function createBooking(user_id, listing_id) {
  const ref = db.collection('bookings').doc();
  const payload = {
    id: ref.id,
    user_id,
    listing_id,
    status: 'confirmed',
    created_at: firebase.firestore.FieldValue.serverTimestamp()
  };
  await ref.set(payload);
  return payload;
}

// -------------------------------------------------------------------
// Auth Cache (localStorage + Firebase sync)
// -------------------------------------------------------------------
const authCache = {
  set(u) { localStorage.setItem('tv_user', JSON.stringify(u)); },
  get() { try { return JSON.parse(localStorage.getItem('tv_user')); } catch { return null; } },
  clear() { localStorage.removeItem('tv_user'); }
};

function requireAuth(role) {
  const u = authCache.get();
  if (!u) { location.href = '/login.html'; return false; }
  if (role && u.role !== role) {
    location.href = u.role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html';
    return false;
  }
  return true;
}

// Keep cache in sync
auth.onAuthStateChanged(fbUser => {
  if (fbUser) {
    db.collection('users').doc(fbUser.uid).get().then(snap => {
      if (snap.exists) {
        const data = snap.data();
        const cached = {
          id: fbUser.uid,
          email: fbUser.email,
          name: data.name || fbUser.email.split('@')[0],
          role: data.role || 'tourist'
        };
        authCache.set(cached);
        if (location.pathname.includes('login') || location.pathname.includes('signup')) {
          location.href = cached.role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html';
        }
      }
    });
  } else {
    authCache.clear();
  }
});

// -------------------------------------------------------------------
// Contact Form
// -------------------------------------------------------------------
(function () {
  const form = $('#contact-form');
  if (!form) return;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {
      name: fd.get('name').trim(),
      email: fd.get('email').trim().toLowerCase(),
      message: fd.get('message').trim(),
      created_at: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (!payload.name || !payload.email || !payload.message) {
      return alert('Please fill in all fields.');
    }

    try {
      await db.collection('contacts').add(payload);
      alert('Thank you! Your message has been sent.');
      form.reset();
    } catch (err) {
      console.error(err);
      alert('Failed to send message. Please try again later.');
    }
  });
})();

// -------------------------------------------------------------------
// Home Page: Trending + Testimonials
// -------------------------------------------------------------------
(async function initHomePage() {
  if (!location.pathname.match(/^\/(index\.html)?$/)) return;

  const authActions = $('#auth-actions');
  const trendingGrid = $('#trending-grid');
  const storiesTrack = $('#stories-track');

  function updateAuthHeader() {
    const user = authCache.get();
    if (user) {
      authActions.innerHTML = `
        <button id="logout-btn" class="btn btn-ghost">Logout</button>
        <a href="${user.role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html'}" class="btn btn-primary">Dashboard</a>
      `;
      $('#logout-btn')?.addEventListener('click', async () => {
        await auth.signOut();
        authCache.clear();
        location.reload();
      });
    } else {
      authActions.innerHTML = `
        <a href="/login.html" class="btn btn-ghost">Log in</a>
        <a href="/signup.html" class="btn btn-primary">Sign up</a>
      `;
    }
  }

  async function loadTrending() {
    try {
      const items = await getListings();
      trendingGrid.innerHTML = items.length
        ? items.slice(0, 8).map(cardTemplate).join('')
        : '<p class="muted">No trending destinations yet.</p>';
      $$('#trending-grid img').forEach(lazyImg);
    } catch (err) {
      console.error(err);
      trendingGrid.innerHTML = '<p class="muted">Failed to load trending.</p>';
    }
  }

  async function loadTestimonials() {
    try {
      const snap = await db.collection('testimonials').orderBy('created_at', 'desc').limit(6).get();
      if (snap.empty) throw new Error();
      const items = snap.docs.map(d => d.data());
      storiesTrack.innerHTML = items.map(s => `<blockquote class="card" style="padding:16px"><p>“${s.q}”</p><footer class="muted">${s.a}</footer></blockquote>`).join('');
    } catch {
      const demo = [
        {q:'The aurora dome was pure magic...', a:'– Mila K.'},
        {q:'Booked a last-minute getaway to Amalfi...', a:'– Brian P.'},
        {q:'Our Kyoto stay had incredible authenticity...', a:'– Akira T.'}
      ];
      storiesTrack.innerHTML = demo.map(s => `<blockquote class="card" style="padding:16px"><p>“${s.q}”</p><footer class="muted">${s.a}</footer></blockquote>`).join('');
    }
  }

  $('#quick-search')?.addEventListener('submit', e => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    location.href = q ? `/explore.html?q=${encodeURIComponent(q)}` : '/explore.html';
  });

  updateAuthHeader();
  await Promise.all([loadTrending(), loadTestimonials()]);
  auth.onAuthStateChanged(updateAuthHeader);
})();

// -------------------------------------------------------------------
// Explore Page: Filterable Grid
// -------------------------------------------------------------------
(async function initExplorePage() {
  if (!location.pathname.includes('explore.html')) return;

  const grid = $('#trending-grid');
  const form = $('#explore-filter');
  let allListings = [];

  function updateAuthNav() {
    const user = authCache.get();
    const loginLink = $('#auth-login');
    const signupLink = $('#auth-signup');
    if (user) {
      loginLink.textContent = 'Dashboard';
      loginLink.href = user.role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html';
      signupLink.style.display = 'none';
    } else {
      loginLink.textContent = 'Login';
      loginLink.href = '/login.html';
      signupLink.style.display = '';
    }
  }

  async function loadListings() {
    try {
      allListings = await getListings();
      renderListings(allListings);
    } catch (err) {
      console.error(err);
      grid.innerHTML = '<p class="muted">Failed to load listings.</p>';
    }
  }

  function renderListings(items) {
    grid.innerHTML = items.length
      ? items.map(cardTemplate).join('')
      : '<p class="muted">No destinations match your filters.</p>';
    $$('#trending-grid img').forEach(lazyImg);
  }

  function applyFilters() {
    const fd = new FormData(form);
    const q = (fd.get('q') || '').trim().toLowerCase();
    const price = fd.get('price');
    const rating = fd.get('rating');

    let filtered = allListings;

    if (q) {
      filtered = filtered.filter(p =>
        p.title.toLowerCase().includes(q) || p.place.toLowerCase().includes(q)
      );
    }

    if (price && price !== 'any') {
      const max = price === '401' ? Infinity : Number(price);
      filtered = filtered.filter(p => p.price <= max);
    }

    if (rating && rating !== 'any') {
      const min = Number(rating);
      filtered = filtered.filter(p => p.rating >= min);
    }

    renderListings(filtered);
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    applyFilters();
  });

  await loadListings();
  updateAuthNav();
  auth.onAuthStateChanged(updateAuthNav);
})();

// -------------------------------------------------------------------
// Details Page: Load + Book (FIXED: Redirect after save)
// -------------------------------------------------------------------
(async function loadDetailsPage() {
  if (!location.pathname.includes('details.html')) return;

  const urlParams = new URLSearchParams(location.search);
  const listingId = urlParams.get('id');
  if (!listingId) { alert('Invalid listing'); location.href = '/explore.html'; return; }

  try {
    const doc = await db.collection('listings').doc(listingId).get();
    if (!doc.exists) { alert('Listing not found'); location.href = '/explore.html'; return; }

    const listing = normalizeListing(doc.data());

    $('#detail-img').src = listing.img;
    $('#detail-title').textContent = listing.title;
    $('#detail-meta').textContent = `${listing.rating} • ${Math.floor(Math.random() * 160) + 40} reviews • $${listing.price}/night`;
    $('#detail-desc').textContent = listing.description || 'Escape to a world where nature meets comfort...';

    const chips = ['Free Wi-Fi', 'Breakfast', 'Pool', 'Pet Friendly', 'Ocean View'].slice(0, Math.floor(Math.random() * 3) + 2);
    $('#detail-chips').innerHTML = chips.map(c => `<span class="chip">${c}</span>`).join('');

    const similarQuery = listing.place
      ? db.collection('listings').where('place', '==', listing.place).limit(4)
      : db.collection('listings').orderBy('rating', 'desc').limit(4);

    const similarSnap = await similarQuery.get();
    const similar = similarSnap.docs
      .filter(d => d.id !== listingId)
      .map(d => normalizeListing(d.data()))
      .slice(0, 4);

    const similarGrid = $('#similar');
    similarGrid.innerHTML = similar.length
      ? similar.map(cardTemplate).join('')
      : '<p class="muted">No similar places found.</p>';
    $$('#similar img').forEach(lazyImg);

    $('#btn-book').addEventListener('click', async () => {
      const user = authCache.get();
      if (!user) { location.href = '/login.html'; return; }

      try {
        await createBooking(user.id, listingId);
        alert('Booking confirmed! Redirecting to your bookings...');
        await new Promise(r => setTimeout(r, 800)); // Wait for Firestore sync
        location.href = '/bookings.html';
      } catch (err) {
        console.error(err);
        alert('Booking failed: ' + err.message);
      }
    });

  } catch (err) {
    console.error(err);
    alert('Failed to load listing.');
  }
})();

// -------------------------------------------------------------------
// Tourist Dashboard: KPIs + Recommendations
// -------------------------------------------------------------------
(async function loadTouristDashboard() {
  if (!location.pathname.includes('dashboard-tourist.html')) return;

  const user = authCache.get();
  if (!user || user.role !== 'tourist') { location.href = '/login.html'; return; }

  let upcomingCount = 0;
  let savedCount = 0;
  let unreadMsgCount = 0;
  let loyalty = 'Bronze';

  try {
    // Profile
    try {
      const userDoc = await db.collection('users').doc(user.id).get();
      if (userDoc.exists) {
        const data = userDoc.data();
        $('#u-name').textContent = data.name || data.email?.split('@')[0] || 'Traveler';
      }
    } catch (e) { console.warn(e); }

    // Bookings
    try {
      const bookingsSnap = await db.collection('bookings').where('user_id', '==', user.id).get();
      const now = Date.now();
      upcomingCount = 0;

      bookingsSnap.forEach(doc => {
        const b = doc.data();
        let dateMs = 0;
        if (b.created_at && typeof b.created_at.toDate === 'function') {
          dateMs = b.created_at.toDate().getTime();
        } else if (b.created_at?._seconds) {
          dateMs = b.created_at._seconds * 1000;
        }
        if (dateMs > now) upcomingCount++;
      });

      const totalBookings = bookingsSnap.size;
      loyalty = totalBookings >= 10 ? 'Platinum'
              : totalBookings >= 5 ? 'Gold'
              : totalBookings >= 2 ? 'Silver'
              : 'Bronze';
    } catch (e) { console.warn(e); }

    // Saved
    try {
      const savedSnap = await db.collection('saved').where('user_id', '==', user.id).get();
      savedCount = savedSnap.size;
    } catch (e) { console.warn(e); }

    // Messages
    try {
      const msgSnap = await db.collection('messages').where('to_id', '==', user.id).where('read', '==', false).get();
      unreadMsgCount = msgSnap.size;
    } catch (e) { console.warn(e); }

    $('#kpi-trips').textContent = upcomingCount;
    $('#kpi-saved').textContent = savedCount;
    $('#kpi-msgs').textContent = unreadMsgCount;
    $('#kpi-loyalty').textContent = loyalty;

    // Recommendations
    try {
      const listingsSnap = await db.collection('listings').orderBy('rating', 'desc').limit(6).get();
      const items = listingsSnap.docs.map(d => normalizeListing(d.data()));
      const grid = $('#tourist-recs');
      grid.innerHTML = items.length
        ? items.map(cardTemplate).join('')
        : '<p class="muted">No recommendations yet. <a href="/explore.html">Explore now!</a></p>';
      $$('#tourist-recs img').forEach(lazyImg);
    } catch (e) {
      $('#tourist-recs').innerHTML = '<p class="muted">Failed to load recommendations.</p>';
    }

  } catch (err) {
    console.error(err);
    alert('Dashboard failed to load. Please refresh.');
  }
})();

// -------------------------------------------------------------------
// Owner Dashboard: KPIs + Listings
// -------------------------------------------------------------------
(async function loadOwnerDashboard() {
  if (!location.pathname.includes('dashboard-owner.html')) return;

  const user = authCache.get();
  if (!user || user.role !== 'owner') { location.href = '/login.html'; return; }

  try {
    const listingsSnap = await db.collection('listings').where('owner_id', '==', user.id).get();
    const listings = listingsSnap.docs.map(d => d.data());

    const tbody = $('#owner-listings');
    tbody.innerHTML = listings.map(p => `
      <tr>
        <td>${p.title}</td>
        <td>${p.place || p.location}</td>
        <td>$${p.price}</td>
        <td><button class="btn btn-ghost small" onclick="editListing('${p.id}')">Edit</button></td>
      </tr>
    `).join('') || '<tr><td colspan="4" class="muted">No listings yet.</td></tr>';

    let thisMonthBookings = [];
    let totalRevenue = 0;
    let avgRating = '—';

    if (listings.length > 0) {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      
      const bookingsSnap = await db.collection('bookings')
        .where('listing_id', 'in', listings.map(l => l.id))
        .get();

      thisMonthBookings = bookingsSnap.docs
        .map(d => d.data())
        .filter(b => b.created_at?.toDate?.() >= monthStart);

      totalRevenue = thisMonthBookings.reduce((sum, b) => {
        const listing = listings.find(l => l.id === b.listing_id);
        return sum + (listing?.price || 0);
      }, 0);

      avgRating = (listings.reduce((sum, l) => sum + (l.rating || 0), 0) / listings.length).toFixed(1);
    }

    $('#kpi-listings').textContent = listings.length;
    $('#kpi-bookings').textContent = thisMonthBookings.length;
    $('#kpi-rating').textContent = avgRating;
    $('#kpi-revenue').textContent = `$${totalRevenue.toLocaleString()}`;

  } catch (err) {
    console.error(err);
    alert('Failed to load dashboard.');
  }
})();

function editListing(id) {
  location.href = `/owners.html#edit-${id}`;
}

// -------------------------------------------------------------------
// Owners Page: Create & List (CLOUDINARY)
// -------------------------------------------------------------------
(async function initOwnersPage() {
  if (!location.pathname.includes('owners.html')) return;

  const user = authCache.get();
  if (!user || user.role !== 'owner') { location.href = '/login.html'; return; }

  const form = $('#owner-create-form');
  const tableBody = $('#owner-listings-table');
  const authActions = $('#auth-actions');
  const createBtn = $('#create-btn');
  const defaultTxt = createBtn.querySelector('.default');
  const uploadTxt = createBtn.querySelector('.uploading');
  const progressContainer = $('#upload-progress');

  authActions.innerHTML = `
    <a href="/dashboard-owner.html" class="btn btn-ghost">Dashboard</a>
    <button id="logout-btn" class="btn btn-ghost">Logout</button>
  `;
  $('#logout-btn').addEventListener('click', async () => {
    await auth.signOut();
    authCache.clear();
    location.href = '/';
  });

  async function loadListings() {
    try {
      const snap = await db.collection('listings')
        .where('owner_id', '==', user.id)
        .orderBy('title')
        .get();

      const listings = snap.docs.map(d => d.data());

      tableBody.innerHTML = listings.length
        ? listings.map(p => `
          <tr>
            <td>${p.title}</td>
            <td>${p.place || p.location}</td>
            <td>$${p.price}</td>
            <td><span class="chip chip-success">Active</span></td>
          </tr>
        `).join('')
        : '<tr><td colspan="4" class="muted">No listings yet. Create one above!</td></tr>';
    } catch (err) {
      tableBody.innerHTML = '<tr><td colspan="4" class="muted">Failed to load.</td></tr>';
    }
  }

  async function uploadToCloudinary(file) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', 'terravista-listings');
    formData.append('folder', 'terravista/listings');

    const res = await fetch('https://api.cloudinary.com/v1_1/dzsejwija/image/upload', {
      method: 'POST',
      body: formData
    });

    if (!res.ok) throw new Error('Upload failed');
    const data = await res.json();
    return data.secure_url;
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();

    const fd = new FormData(form);
    const title = fd.get('title').trim();
    const location = fd.get('location').trim();
    const price = Number(fd.get('price'));
    const file = fd.get('imageFile');

    if (!title || !location || !price || !file) {
      alert('Please fill all fields and select a photo.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert('Image must be ≤ 10 MB.');
      return;
    }

    defaultTxt.style.display = 'none';
    uploadTxt.style.display = 'inline';
    progressContainer.style.display = 'block';
    createBtn.disabled = true;

    try {
      const imageUrl = await uploadToCloudinary(file);
      const payload = {
        owner_id: user.id,
        title, location, place: location, price, image: imageUrl, rating: 4.8,
        created_at: firebase.firestore.FieldValue.serverTimestamp()
      };

      await createListing(payload);
      alert('Listing created!');
      form.reset();
      await loadListings();
    } catch (err) {
      alert('Failed: ' + err.message);
    } finally {
      defaultTxt.style.display = 'inline';
      uploadTxt.style.display = 'none';
      progressContainer.style.display = 'none';
      createBtn.disabled = false;
    }
  });

  await loadListings();
})();

// -------------------------------------------------------------------
// Profile Page
// -------------------------------------------------------------------
(async function initProfilePage() {
  if (!location.pathname.includes('profile.html')) return;

  const user = authCache.get();
  if (!user) { location.href = '/login.html'; return; }

  const form = $('#profile-form');
  const chipsContainer = $('#pref-chips');
  const userRef = db.collection('users').doc(user.id);
  let preferences = [];

  async function loadProfile() {
    const doc = await userRef.get();
    if (!doc.exists) return;
    const data = doc.data();
    form.name.value = data.name || '';
    form.email.value = data.email || '';
    form.phone.value = data.phone || '';
    preferences = Array.isArray(data.preferences) ? data.preferences : [];
    renderPreferences();
  }

  function renderPreferences() {
    const all = ['Sea', 'Mountains', 'City', 'Culture', 'Nature', 'Adventure'];
    chipsContainer.innerHTML = all.map(pref => {
      const selected = preferences.includes(pref);
      return selected
        ? `<span class="chip chip-selected" data-pref="${pref}">${pref} ×</span>`
        : `<span class="chip chip-add" data-pref="${pref}">+ ${pref}</span>`;
    }).join('');
  }

  chipsContainer.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const pref = chip.dataset.pref;
    if (chip.classList.contains('chip-selected')) {
      preferences = preferences.filter(p => p !== pref);
    } else if (chip.classList.contains('chip-add')) {
      preferences.push(pref);
    }
    renderPreferences();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const payload = {
      name: form.name.value.trim(),
      email: form.email.value.trim().toLowerCase(),
      phone: form.phone.value.trim(),
      preferences
    };
    if (!payload.name || !payload.email) { alert('Name and email required.'); return; }
    try {
      await userRef.update(payload);
      alert('Profile saved!');
      authCache.set({ ...user, ...payload });
    } catch (err) {
      alert('Failed to save.');
    }
  });

  $('#logout-btn').addEventListener('click', async () => {
    await auth.signOut();
    authCache.clear();
    location.href = '/';
  });

  await loadProfile();
})();

// -------------------------------------------------------------------
// Login Page
// -------------------------------------------------------------------
(function initLoginPage() {
  if (!location.pathname.includes('login.html')) return;

  const form = $('#login-form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const email = fd.get('email').trim().toLowerCase();
    const password = fd.get('password');

    if (!email || !password) { alert('Fill in all fields.'); return; }

    try {
      const cred = await auth.signInWithEmailAndPassword(email, password);
      const userDoc = await db.collection('users').doc(cred.user.uid).get();
      if (!userDoc.exists) throw new Error('Profile missing');
      const data = userDoc.data();
      const user = { id: cred.user.uid, email, name: data.name || email.split('@')[0], role: data.role || 'tourist' };
      authCache.set(user);
      location.href = user.role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html';
    } catch (err) {
      alert(err.message || 'Invalid login.');
    }
  });

  auth.onAuthStateChanged(fbUser => {
    if (fbUser) {
      db.collection('users').doc(fbUser.uid).get().then(snap => {
        if (snap.exists) {
          const data = snap.data();
          const user = { id: fbUser.uid, email: fbUser.email, name: data.name || fbUser.email.split('@')[0], role: data.role || 'tourist' };
          authCache.set(user);
          location.href = user.role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html';
        }
      });
    }
  });
})();

// -------------------------------------------------------------------
// Signup Page
// -------------------------------------------------------------------
(function initSignupPage() {
  if (!location.pathname.includes('signup.html')) return;

  const form = $('#signup-form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = fd.get('name').trim();
    const email = fd.get('email').trim().toLowerCase();
    const password = fd.get('password');
    const role = fd.get('role') || 'tourist';

    if (!name || !email || !password) { alert('Fill all fields.'); return; }
    if (password.length < 6) { alert('Password too short.'); return; }

    try {
      const cred = await auth.createUserWithEmailAndPassword(email, password);
      const userData = { name, email, role, created_at: firebase.firestore.FieldValue.serverTimestamp() };
      await db.collection('users').doc(cred.user.uid).set(userData);
      const user = { id: cred.user.uid, email, name, role };
      authCache.set(user);
      location.href = role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html';
    } catch (err) {
      alert(err.message || 'Signup failed.');
    }
  });

  auth.onAuthStateChanged(fbUser => {
    if (fbUser) {
      db.collection('users').doc(fbUser.uid).get().then(snap => {
        if (snap.exists) {
          const data = snap.data();
          const user = { id: fbUser.uid, email: fbUser.email, name: data.name || fbUser.email.split('@')[0], role: data.role || 'tourist' };
          authCache.set(user);
          location.href = user.role === 'owner' ? '/dashboard-owner.html' : '/dashboard-tourist.html';
        }
      });
    }
  });
})();

// -------------------------------------------------------------------
// Bookings Page: Safe, No Infinite Load
// -------------------------------------------------------------------
(async function initBookingsPage() {
  if (!location.pathname.includes('bookings.html')) return;

  const user = authCache.get();
  if (!user) { location.href = '/login.html'; return; }

  const container = $('#bookings-container');
  const title = $('#page-title');
  const subtitle = $('#page-subtitle');

  $('#auth-actions').innerHTML = `<button id="logout-btn" class="btn btn-ghost">Logout</button>`;
  $('#logout-btn').addEventListener('click', async () => {
    await auth.signOut();
    authCache.clear();
    location.href = '/';
  });

  container.innerHTML = '<p class="muted">Loading bookings...</p>';

  try {
    const listingsSnap = await db.collection('listings').get();
    const listingsMap = {};
    listingsSnap.forEach(doc => {
      const l = doc.data();
      if (l.id) listingsMap[l.id] = l;
    });

    let bookings = [];

    if (user.role === 'tourist') {
      title.textContent = 'My Trips';
      subtitle.textContent = 'Your upcoming and past bookings.';

      const snap = await db.collection('bookings')
        .where('user_id', '==', user.id)
        .orderBy('created_at', 'desc')
        .get();

      bookings = snap.docs.map(doc => {
        const b = doc.data();
        const listing = listingsMap[b.listing_id] || { title: 'Unknown', image: '/static/img/placeholder.jpg', place: '' };
        return { id: doc.id, ...b, listing };
      });

    } else {
      title.textContent = 'Guest Bookings';
      subtitle.textContent = 'Reservations for your properties.';

      const ownerListings = Object.values(listingsMap).filter(l => l.owner_id === user.id);
      if (ownerListings.length === 0) {
        container.innerHTML = '<p class="muted">No listings yet. <a href="/owners.html">Create one</a>.</p>';
        return;
      }

      const snap = await db.collection('bookings')
        .where('listing_id', 'in', ownerListings.map(l => l.id))
        .orderBy('created_at', 'desc')
        .get();

      bookings = snap.docs.map(doc => {
        const b = doc.data();
        const listing = ownerListings.find(l => l.id === b.listing_id) || { title: 'Unknown', image: '', place: '' };
        return { id: doc.id, ...b, listing };
      });
    }

    if (bookings.length === 0) {
      container.innerHTML = '<p class="muted">No bookings yet.</p>';
      return;
    }

    const now = Date.now();
    const html = bookings.map(b => {
      let dateStr = 'Unknown date';
      try {
        const d = b.created_at?.toDate?.() || new Date(b.created_at?._seconds * 1000);
        dateStr = d.toLocaleDateString();
      } catch {}

      const isUpcoming = b.created_at && 
        (b.created_at.toDate?.()?.getTime() || b.created_at._seconds * 1000) > now;

      return `
        <div class="card elevate" style="display:flex; gap:16px; align-items:center; margin-bottom:16px">
          <img src="${b.listing.image || '/static/img/placeholder.jpg'}" 
               alt="${b.listing.title}" 
               style="width:100px; height:100px; object-fit:cover; border-radius:8px" loading="lazy">
          <div style="flex:1">
            <strong>${b.listing.title}</strong><br>
            <span class="muted">${b.listing.place || b.listing.location || 'Unknown'}</span><br>
            <small>Booked on: ${dateStr}</small><br>
            <span class="chip ${isUpcoming ? 'chip-success' : 'chip-muted'}">
              ${isUpcoming ? 'Upcoming' : 'Completed'}
            </span>
          </div>
          ${user.role === 'tourist' && isUpcoming ? `
            <button class="btn btn-ghost small" onclick="cancelBooking('${b.id}')">Cancel</button>
          ` : ''}
        </div>
      `;
    }).join('');

    container.innerHTML = html;

    window.cancelBooking = async (id) => {
      if (!confirm('Cancel this booking?')) return;
      try {
        await db.collection('bookings').doc(id).delete();
        alert('Booking canceled.');
        location.reload();
      } catch (err) {
        alert('Failed to cancel.');
      }
    };

  } catch (err) {
    console.error(err);
    container.innerHTML = '<p class="muted">Failed to load. Please refresh.</p>';
  }
})();

// -------------------------------------------------------------------
// Carousel
// -------------------------------------------------------------------
(function () {
  const carousel = document.querySelector('[data-carousel]');
  if (!carousel) return;
  const track = carousel.querySelector('.carousel-track');
  const prev = carousel.querySelector('.prev');
  const next = carousel.querySelector('.next');
  prev.addEventListener('click', () => track.scrollBy({ left: -400, behavior: 'smooth' }));
  next.addEventListener('click', () => track.scrollBy({ left: 400, behavior: 'smooth' }));
})();