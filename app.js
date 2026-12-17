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
  return val;
}

let state = {
  token: getOrCreateToken(),
  profile: null,
  feed: [],
  matches: [],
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
  cardBio: document.getElementById('cardBio'),
  skipBtn: document.getElementById('skipBtn'),
  likeBtn: document.getElementById('likeBtn'),
  matchesList: document.getElementById('matchesList'),
  matchesEmpty: document.getElementById('matchesEmpty'),
  profileForm: document.getElementById('profileForm'),
  formTitle: document.getElementById('formTitle'),
  formMsg: document.getElementById('formMsg'),
  myTokenDisplay: document.getElementById('myTokenDisplay'),
  deleteProfileBtn: document.getElementById('deleteProfileBtn'),
  matchModal: document.getElementById('matchModal'),
  matchModalText: document.getElementById('matchModalText'),
};

function switchTab(name) {
  els.tabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  els.panels.forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
}

els.tabs.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('goCreateProfileBtn').addEventListener('click', () => switchTab('profile'));
document.getElementById('closeModalBtn').addEventListener('click', () => els.matchModal.classList.add('hidden'));
document.getElementById('goMatchesBtn').addEventListener('click', () => {
  els.matchModal.classList.add('hidden');
  switchTab('matches');
});

function renderProfileForm() {
  els.myTokenDisplay.textContent = state.token;
  const p = state.profile;
  if (!p) {
    els.formTitle.textContent = 'Tạo thẻ hồ sơ';
    els.deleteProfileBtn.classList.add('hidden');
    return;
  }
  els.formTitle.textContent = 'Cập nhật thẻ hồ sơ';
  els.deleteProfileBtn.classList.remove('hidden');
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

    const tags = document.createElement('div');
    tags.className = 'card-tags';
    [m.faculty, m.cohort, m.goal].forEach((txt, idx) => {
      const span = document.createElement('span');
      span.className = idx === 2 ? 'tag goal-tag' : 'tag';
      span.textContent = txt;
      tags.appendChild(span);
    });

    const title = document.createElement('h3');
    title.textContent = m.nickname;

    const bio = document.createElement('p');
    bio.className = 'hint';
    bio.textContent = m.bio || 'Hai bạn đã ghép đôi thành công!';

    const links = document.createElement('div');
    links.className = 'match-links';

    [
      { key: 'ig', label: 'Instagram' },
      { key: 'fb', label: 'Facebook' },
      { key: 'tt', label: 'TikTok' },
    ].forEach(({ key, label }) => {
      const url = normalizeSocialUrl(key, m[key]);
      if (!url) return;
      const a = document.createElement('a');
      a.className = 'social-btn';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `Mở ${label} ↗`;
      links.appendChild(a);
    });

    item.append(tags, title, bio, links);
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
  const stats = meData.stats || { users: 0, matches: 0 };
  els.statsPill.textContent = `${stats.users} bạn • ${stats.matches} cặp`;

  renderProfileForm();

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

els.profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.formMsg.textContent = '';

  const ig = document.getElementById('ig').value.trim();
  const fb = document.getElementById('fb').value.trim();
  const tt = document.getElementById('tt').value.trim();
  if (!ig && !fb && !tt) {
    els.formMsg.textContent = 'Vui lòng nhập ít nhất 1 kênh Instagram, Facebook hoặc TikTok.';
    return;
  }

  const saveBtn = document.getElementById('saveProfileBtn');
  saveBtn.disabled = true;
  const { error } = await sb.rpc('upsert_my_profile', {
    p_token: state.token,
    p_nickname: document.getElementById('nickname').value,
    p_faculty: document.getElementById('faculty').value,
    p_cohort: document.getElementById('cohort').value,
    p_gender: document.getElementById('gender').value,
    p_looking_for: document.getElementById('lookingFor').value,
    p_goal: document.getElementById('goal').value,
    p_bio: document.getElementById('bio').value,
    p_ig: ig,
    p_fb: fb,
    p_tt: tt,
  });
  saveBtn.disabled = false;

  if (error) {
    els.formMsg.textContent = 'Không lưu được: ' + error.message;
    return;
  }

  els.formMsg.textContent = 'Đã lưu thẻ thành công!';
  await loadAll();
  switchTab('discover');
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
  await loadAll();
  alert(state.profile ? 'Đã khôi phục hồ sơ thành công!' : 'Không tìm thấy hồ sơ với mã này.');
});

els.deleteProfileBtn.addEventListener('click', async () => {
  if (!confirm('Bạn chắc chắn muốn xóa thẻ của mình khỏi hệ thống?')) return;
  await sb.rpc('delete_my_profile', { p_token: state.token });
  state.profile = null;
  els.profileForm.reset();
  await loadAll();
});

loadAll();
