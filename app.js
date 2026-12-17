const SUPABASE_URL = 'https://jvvnjvjhveqtibblkzgc.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_bGKdSQq5h-5tVOiSJe5wiQ_at3UANns';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const TOKEN_KEY = 'cnda_match_token';
const SKIP_KEY = 'cnda_match_skipped';

function getOrCreateToken() {
  let t = localStorage.getItem(TOKEN_KEY);
  if (!t || t.length < 8) {
    t = 'cnda_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    localStorage.setItem(TOKEN_KEY, t);
  }
  return t;
}

function getSkippedSet() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SKIP_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function addSkippedId(id) {
  const s = getSkippedSet();
  s.add(id);
  localStorage.setItem(SKIP_KEY, JSON.stringify([...s]));
}

function normalizeSocialUrl(platform, raw) {
  const val = (raw || '').trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) return val;
  const clean = val.replace(/^@/, '');
  if (platform === 'ig') return `https://instagram.com/${clean}`;
  if (platform === 'fb') return `https://facebook.com/${clean}`;
  if (platform === 'tt') return `https://tiktok.com/@${clean}`;
  if (platform === 'locket') return `https://locket.cam/${clean}`;
  return val;
}

// Resize & compress image in browser so uploads stay fast and lightweight
function compressImage(file, maxSide = 900, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Không nén được ảnh'))),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không đọc được file ảnh'));
    };
    img.src = url;
  });
}

let state = {
  token: getOrCreateToken(),
  profile: null,
  feed: [],
  matches: [],
  editing: false,
  pendingFile: null,
  photoUrlDraft: '',
  reportingTarget: null,
};

const els = {
  statsPill: document.getElementById('statsPill'),
  matchBadge: document.getElementById('matchBadge'),
  tabs: document.querySelectorAll('.tab'),
  panels: document.querySelectorAll('.panel'),
  discoverNeedProfile: document.getElementById('discoverNeedProfile'),
  discoverCardWrap: document.getElementById('discoverCardWrap'),
  discoverEmpty: document.getElementById('discoverEmpty'),
  cardFaculty: document.getElementById('cardFaculty'),
  cardCohort: document.getElementById('cardCohort'),
  cardGoal: document.getElementById('cardGoal'),
  cardName: document.getElementById('cardName'),
  cardGender: document.getElementById('cardGender'),
  cardPhotoImg: document.getElementById('cardPhotoImg'),
  cardPhotoPlaceholder: document.getElementById('cardPhotoPlaceholder'),
  cardInitial: document.getElementById('cardInitial'),
  cardBio: document.getElementById('cardBio'),
  skipBtn: document.getElementById('skipBtn'),
  likeBtn: document.getElementById('likeBtn'),
  matchesList: document.getElementById('matchesList'),
  matchesEmpty: document.getElementById('matchesEmpty'),
  profileViewWrap: document.getElementById('profileViewWrap'),
  myTags: document.getElementById('myTags'),
  myName: document.getElementById('myName'),
  myMeta: document.getElementById('myMeta'),
  myPhotoImg: document.getElementById('myPhotoImg'),
  myPhotoPlaceholder: document.getElementById('myPhotoPlaceholder'),
  myInitial: document.getElementById('myInitial'),
  myBio: document.getElementById('myBio'),
  mySocialList: document.getElementById('mySocialList'),
  profileForm: document.getElementById('profileForm'),
  formTitle: document.getElementById('formTitle'),
  formMsg: document.getElementById('formMsg'),
  saveProfileBtn: document.getElementById('saveProfileBtn'),
  cancelEditBtn: document.getElementById('cancelEditBtn'),
  photoInput: document.getElementById('photoInput'),
  photoPreviewImg: document.getElementById('photoPreviewImg'),
  photoPreviewEmpty: document.getElementById('photoPreviewEmpty'),
  removePhotoBtn: document.getElementById('removePhotoBtn'),
  myTokenDisplay: document.getElementById('myTokenDisplay'),
  deleteProfileBtn: document.getElementById('deleteProfileBtn'),
  matchModal: document.getElementById('matchModal'),
  matchModalText: document.getElementById('matchModalText'),
  reportModal: document.getElementById('reportModal'),
  reportTargetText: document.getElementById('reportTargetText'),
  reportReason: document.getElementById('reportReason'),
  confirmReportBtn: document.getElementById('confirmReportBtn'),
};

function switchTab(name) {
  els.tabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  els.panels.forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
}

els.tabs.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('goCreateProfileBtn').addEventListener('click', () => switchTab('profile'));
document.getElementById('goExploreBtn').addEventListener('click', () => switchTab('discover'));
document.getElementById('closeModalBtn').addEventListener('click', () => els.matchModal.classList.add('hidden'));
document.getElementById('goMatchesBtn').addEventListener('click', () => {
  els.matchModal.classList.add('hidden');
  switchTab('matches');
});

function setPhotoBox(imgEl, placeholderEl, initialEl, photoUrl, nickname) {
  if (photoUrl) {
    imgEl.src = photoUrl;
    imgEl.classList.remove('hidden');
    placeholderEl.classList.add('hidden');
  } else {
    imgEl.removeAttribute('src');
    imgEl.classList.add('hidden');
    placeholderEl.classList.remove('hidden');
    if (initialEl) initialEl.textContent = (nickname || '?').trim().charAt(0).toUpperCase();
  }
}

function buildSocialLinks(container, record) {
  container.innerHTML = '';
  [
    { key: 'ig', label: 'Instagram' },
    { key: 'fb', label: 'Facebook' },
    { key: 'tt', label: 'TikTok' },
    { key: 'locket', label: 'Locket' },
  ].forEach(({ key, label }) => {
    const url = normalizeSocialUrl(key, record[key]);
    if (!url) return;
    const a = document.createElement('a');
    a.className = 'social-btn';
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `${label} ↗`;
    container.appendChild(a);
  });
}

function renderProfileSection() {
  els.myTokenDisplay.textContent = state.token;
  const p = state.profile;
  const showForm = !p || state.editing;

  els.profileViewWrap.classList.toggle('hidden', showForm);
  els.profileForm.classList.toggle('hidden', !showForm);
  els.deleteProfileBtn.classList.toggle('hidden', !p);

  if (p && !showForm) {
    els.myTags.innerHTML = '';
    [p.faculty, p.cohort, p.goal].forEach((txt, idx) => {
      const span = document.createElement('span');
      span.className = idx === 2 ? 'tag goal-tag' : 'tag';
      span.textContent = txt;
      els.myTags.appendChild(span);
    });
    els.myName.textContent = p.nickname;
    els.myMeta.textContent = `${p.gender} • Muốn ghép: ${p.looking_for}`;
    setPhotoBox(els.myPhotoImg, els.myPhotoPlaceholder, els.myInitial, p.photo_url, p.nickname);
    els.myBio.textContent = p.bio || 'Chưa viết giới thiệu ngắn.';
    buildSocialLinks(els.mySocialList, p);
    return;
  }

  // Populate form
  if (!p) {
    els.formTitle.textContent = 'Đăng profile của bạn';
    els.saveProfileBtn.textContent = 'Đăng profile';
    els.cancelEditBtn.classList.add('hidden');
  } else {
    els.formTitle.textContent = 'Chỉnh sửa trang cá nhân';
    els.saveProfileBtn.textContent = 'Lưu thay đổi';
    els.cancelEditBtn.classList.remove('hidden');
    document.getElementById('nickname').value = p.nickname || '';
    document.getElementById('faculty').value = p.faculty || '';
    document.getElementById('cohort').value = p.cohort || '';
    document.getElementById('gender').value = p.gender || 'Nam';
    document.getElementById('lookingFor').value = p.looking_for || 'Tất cả';
    document.getElementById('goal').value = p.goal || 'Tìm người yêu';
    document.getElementById('bio').value = p.bio || '';
    document.getElementById('ig').value = p.ig || '';
    document.getElementById('fb').value = p.fb || '';
    document.getElementById('tt').value = p.tt || '';
    document.getElementById('locket').value = p.locket || '';
  }

  setPhotoBox(els.photoPreviewImg, els.photoPreviewEmpty, null, state.photoUrlDraft, '');
  els.removePhotoBtn.classList.toggle('hidden', !state.photoUrlDraft);
}

function renderDiscover() {
  els.discoverNeedProfile.classList.add('hidden');
  els.discoverCardWrap.classList.add('hidden');
  els.discoverEmpty.classList.add('hidden');

  if (!state.profile) {
    els.discoverNeedProfile.classList.remove('hidden');
    return;
  }
  if (state.feed.length === 0) {
    els.discoverEmpty.classList.remove('hidden');
    return;
  }

  const card = state.feed[0];
  els.cardFaculty.textContent = card.faculty;
  els.cardCohort.textContent = card.cohort;
  els.cardGoal.textContent = card.goal;
  els.cardName.textContent = card.nickname;
  els.cardGender.textContent = `Giới tính: ${card.gender}`;
  setPhotoBox(els.cardPhotoImg, els.cardPhotoPlaceholder, els.cardInitial, card.photo_url, card.nickname);
  els.cardBio.textContent = card.bio || 'Chưa viết giới thiệu ngắn.';
  els.discoverCardWrap.classList.remove('hidden');
}

function renderMatches() {
  const count = state.matches.length;
  els.matchBadge.textContent = count;
  els.matchBadge.classList.toggle('hidden', count === 0);

  els.matchesList.innerHTML = '';
  els.matchesEmpty.classList.toggle('hidden', count > 0);

  state.matches.forEach((m) => {
    const item = document.createElement('article');
    item.className = 'card match-item';

    const head = document.createElement('div');
    head.className = 'match-head';
    if (m.photo_url) {
      const thumb = document.createElement('img');
      thumb.className = 'match-thumb';
      thumb.src = m.photo_url;
      thumb.alt = m.nickname;
      head.appendChild(thumb);
    }

    const headInfo = document.createElement('div');
    const tags = document.createElement('div');
    tags.className = 'card-tags';
    [m.faculty, m.cohort, m.goal].forEach((txt, idx) => {
      const span = document.createElement('span');
      span.className = idx === 2 ? 'tag goal-tag' : 'tag';
      span.textContent = txt;
      tags.appendChild(span);
    });
    const titleRow = document.createElement('div');
    titleRow.className = 'card-top-row';
    const title = document.createElement('h3');
    title.textContent = m.nickname;
    const inlineActions = document.createElement('div');
    inlineActions.className = 'match-actions-inline';

    const unmatchBtn = document.createElement('button');
    unmatchBtn.type = 'button';
    unmatchBtn.className = 'report-link';
    unmatchBtn.textContent = 'Hủy ghép';
    unmatchBtn.addEventListener('click', () => handleUnmatch(m, unmatchBtn));

    const repBtn = document.createElement('button');
    repBtn.type = 'button';
    repBtn.className = 'report-link';
    repBtn.textContent = '🚩 Báo xấu';
    repBtn.addEventListener('click', () => openReportModal(m));

    inlineActions.append(unmatchBtn, repBtn);
    titleRow.append(title, inlineActions);
    headInfo.append(tags, titleRow);
    head.appendChild(headInfo);

    const bio = document.createElement('p');
    bio.className = 'hint';
    bio.textContent = m.bio || 'Hai bạn đã ghép đôi thành công!';

    const links = document.createElement('div');
    links.className = 'match-links';
    buildSocialLinks(links, m);

    item.append(head, bio, links);
    els.matchesList.appendChild(item);
  });
}

async function loadAll() {
  const { data: meData, error: meErr } = await sb.rpc('get_my_profile', { p_token: state.token });
  if (meErr) {
    els.statsPill.textContent = 'Chưa kết nối DB';
    console.error(meErr);
    return;
  }

  state.profile = meData.profile;
  state.photoUrlDraft = state.profile?.photo_url || '';
  state.pendingFile = null;
  const stats = meData.stats || { users: 0, matches: 0 };
  els.statsPill.textContent = `${stats.users} bạn • ${stats.matches} cặp`;

  renderProfileSection();

  if (state.profile) {
    const [{ data: feedData }, { data: matchData }] = await Promise.all([
      sb.rpc('get_feed', { p_token: state.token }),
      sb.rpc('get_matches', { p_token: state.token }),
    ]);
    const skipped = getSkippedSet();
    state.feed = (feedData || []).filter((item) => !skipped.has(item.id));
    state.matches = matchData || [];
  } else {
    state.feed = [];
    state.matches = [];
  }

  renderDiscover();
  renderMatches();
}

document.getElementById('editProfileBtn').addEventListener('click', () => {
  state.editing = true;
  state.photoUrlDraft = state.profile?.photo_url || '';
  state.pendingFile = null;
  renderProfileSection();
});

els.cancelEditBtn.addEventListener('click', () => {
  state.editing = false;
  state.pendingFile = null;
  state.photoUrlDraft = state.profile?.photo_url || '';
  renderProfileSection();
});

els.photoInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  state.pendingFile = file;
  state.photoUrlDraft = URL.createObjectURL(file);
  setPhotoBox(els.photoPreviewImg, els.photoPreviewEmpty, null, state.photoUrlDraft, '');
  els.removePhotoBtn.classList.remove('hidden');
});

els.removePhotoBtn.addEventListener('click', () => {
  state.pendingFile = null;
  state.photoUrlDraft = '';
  els.photoInput.value = '';
  setPhotoBox(els.photoPreviewImg, els.photoPreviewEmpty, null, '', '');
  els.removePhotoBtn.classList.add('hidden');
});

async function handleUnmatch(target, btn) {
  if (!confirm(`Bạn muốn hủy ghép đôi với "${target.nickname}"?`)) return;
  btn.disabled = true;
  const { error } = await sb.rpc('unmatch_profile', {
    p_token: state.token,
    p_target_id: target.id,
  });
  btn.disabled = false;

  if (error) {
    alert('Không hủy ghép được: ' + error.message);
    return;
  }

  addSkippedId(target.id);
  await loadAll();
}

function openReportModal(target) {
  state.reportingTarget = target;
  els.reportTargetText.textContent = `Báo cáo hồ sơ "${target.nickname}". Hồ sơ có nhiều người báo cáo sẽ tự động bị ẩn.`;
  els.reportModal.classList.remove('hidden');
}

document.getElementById('reportCardBtn').addEventListener('click', () => {
  if (state.feed.length) openReportModal(state.feed[0]);
});

document.getElementById('cancelReportBtn').addEventListener('click', () => {
  state.reportingTarget = null;
  els.reportModal.classList.add('hidden');
});

els.confirmReportBtn.addEventListener('click', async () => {
  if (!state.reportingTarget) return;
  els.confirmReportBtn.disabled = true;
  const targetId = state.reportingTarget.id;
  const { error } = await sb.rpc('report_profile', {
    p_token: state.token,
    p_target_id: targetId,
    p_reason: els.reportReason.value,
  });
  els.confirmReportBtn.disabled = false;

  if (error) {
    alert('Không gửi được báo cáo: ' + error.message);
    return;
  }

  state.reportingTarget = null;
  els.reportModal.classList.add('hidden');
  state.feed = state.feed.filter((x) => x.id !== targetId);
  state.matches = state.matches.filter((x) => x.id !== targetId);
  renderDiscover();
  renderMatches();
  alert('Đã gửi báo cáo và ẩn hồ sơ này khỏi danh sách của bạn.');
});

els.profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.formMsg.textContent = '';

  const ig = document.getElementById('ig').value.trim();
  const fb = document.getElementById('fb').value.trim();
  const tt = document.getElementById('tt').value.trim();
  const locket = document.getElementById('locket').value.trim();
  if (!ig && !fb && !tt && !locket) {
    els.formMsg.textContent = 'Vui lòng nhập ít nhất 1 kênh Instagram, Facebook, TikTok hoặc Locket.';
    return;
  }

  els.saveProfileBtn.disabled = true;
  try {
    let finalPhotoUrl = state.photoUrlDraft;
    if (state.pendingFile) {
      els.formMsg.textContent = 'Đang tải ảnh lên...';
      const compressed = await compressImage(state.pendingFile);
      const path = `${state.token}_${Date.now()}.jpg`;
      const { error: upErr } = await sb.storage.from('photos').upload(path, compressed, {
        contentType: 'image/jpeg',
        upsert: true,
      });
      if (upErr) throw upErr;
      finalPhotoUrl = sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
    }

    const { error } = await sb.rpc('upsert_my_profile', {
      p_token: state.token,
      p_nickname: document.getElementById('nickname').value,
      p_faculty: document.getElementById('faculty').value,
      p_cohort: document.getElementById('cohort').value,
      p_gender: document.getElementById('gender').value,
      p_looking_for: document.getElementById('lookingFor').value,
      p_goal: document.getElementById('goal').value,
      p_bio: document.getElementById('bio').value,
      p_photo_url: finalPhotoUrl,
      p_ig: ig,
      p_fb: fb,
      p_tt: tt,
      p_locket: locket,
    });
    if (error) throw error;

    state.editing = false;
    els.formMsg.textContent = 'Đã đăng hồ sơ thành công!';
    await loadAll();
  } catch (err) {
    els.formMsg.textContent = 'Không lưu được: ' + (err.message || err);
  } finally {
    els.saveProfileBtn.disabled = false;
  }
});

els.skipBtn.addEventListener('click', () => {
  if (!state.feed.length) return;
  const current = state.feed.shift();
  addSkippedId(current.id);
  renderDiscover();
});

els.likeBtn.addEventListener('click', async () => {
  if (!state.feed.length) return;
  const current = state.feed[0];
  els.likeBtn.disabled = true;
  const { data, error } = await sb.rpc('like_profile', {
    p_token: state.token,
    p_to_id: current.id,
  });
  els.likeBtn.disabled = false;

  if (error) {
    alert('Có lỗi xảy ra: ' + error.message);
    return;
  }

  state.feed.shift();
  renderDiscover();

  if (data && data.matched) {
    els.matchModalText.textContent = `Bạn và ${current.nickname} đã cùng bấm Thích nhau. Link mạng xã hội đã mở khóa!`;
    els.matchModal.classList.remove('hidden');
    await loadAll();
  }
});

document.getElementById('refreshFeedBtn').addEventListener('click', () => {
  localStorage.removeItem(SKIP_KEY);
  loadAll();
});

document.getElementById('copyTokenBtn').addEventListener('click', async () => {
  await navigator.clipboard.writeText(state.token);
  document.getElementById('copyTokenBtn').textContent = 'Đã chép';
  setTimeout(() => {
    document.getElementById('copyTokenBtn').textContent = 'Sao chép';
  }, 1500);
});

document.getElementById('restoreTokenBtn').addEventListener('click', async () => {
  const val = document.getElementById('restoreTokenInput').value.trim();
  if (val.length < 8) {
    alert('Mã khôi phục không hợp lệ.');
    return;
  }
  localStorage.setItem(TOKEN_KEY, val);
  state.token = val;
  state.editing = false;
  await loadAll();
  alert(state.profile ? 'Đã khôi phục trang cá nhân thành công!' : 'Không tìm thấy hồ sơ với mã này.');
});

els.deleteProfileBtn.addEventListener('click', async () => {
  if (!confirm('Bạn chắc chắn muốn xóa hồ sơ của mình khỏi hệ thống?')) return;
  await sb.rpc('delete_my_profile', { p_token: state.token });
  state.profile = null;
  state.editing = false;
  state.photoUrlDraft = '';
  state.pendingFile = null;
  els.profileForm.reset();
  await loadAll();
});

loadAll();
