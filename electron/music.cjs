const fs = require('node:fs');
const path = require('node:path');

let apiCache = null;

function getApi() {
  if (!apiCache) {
    apiCache = require('@neteasecloudmusicapienhanced/api');
  }
  return apiCache;
}

function getCookieFile(userDataDir) {
  return path.join(userDataDir, 'netease-cookie.json');
}

function loadCookie(userDataDir) {
  try {
    const file = getCookieFile(userDataDir);
    if (!fs.existsSync(file)) return '';
    const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return typeof data.cookie === 'string' ? data.cookie : '';
  } catch {
    return '';
  }
}

function saveCookie(userDataDir, cookie) {
  try {
    const file = getCookieFile(userDataDir);
    fs.writeFileSync(file, JSON.stringify({ cookie: cookie || '', updatedAt: Date.now() }, null, 2), 'utf-8');
  } catch {}
}

function clearCookie(userDataDir) {
  try {
    const file = getCookieFile(userDataDir);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch {}
}

function normalizeTrack(s) {
  if (!s) return null;
  const artists = (s.ar || s.artists || []).map((a) => a.name).filter(Boolean).join(' / ');
  const album = s.al || s.album || {};
  return {
    id: s.id,
    name: s.name || '未知曲目',
    artist: artists || '未知歌手',
    album: album.name || '',
    cover: album.picUrl || '',
    durationMs: s.dt || s.duration || 0,
  };
}

async function getStatus(userDataDir) {
  const cookie = loadCookie(userDataDir);
  if (!cookie) return { loggedIn: false, profile: null };
  try {
    const api = getApi();
    const res = await api.login_status({ cookie });
    const profile = res?.body?.data?.profile || null;
    if (!profile) return { loggedIn: false, profile: null };
    return {
      loggedIn: true,
      profile: {
        userId: profile.userId,
        nickname: profile.nickname,
        avatarUrl: profile.avatarUrl,
      },
    };
  } catch {
    return { loggedIn: false, profile: null };
  }
}

async function qrStart() {
  const api = getApi();
  const keyRes = await api.login_qr_key({ timestamp: Date.now() });
  const key = keyRes?.body?.data?.unikey;
  if (!key) throw new Error('无法生成登录二维码 Key');
  const qrRes = await api.login_qr_create({ key, qrimg: true, timestamp: Date.now() });
  const qrimg = qrRes?.body?.data?.qrimg;
  if (!qrimg) throw new Error('无法生成登录二维码图片');
  return { key, qrimg };
}

async function qrCheck(userDataDir, key) {
  const api = getApi();
  const res = await api.login_qr_check({ key, timestamp: Date.now() });
  const body = res?.body || {};
  const code = body.code;
  if (code === 803 && body.cookie) {
    saveCookie(userDataDir, body.cookie);
  }
  return {
    code,
    message: body.message || '',
  };
}

function logout(userDataDir) {
  clearCookie(userDataDir);
  return { ok: true };
}

async function searchSongs(userDataDir, keywords, limit = 30) {
  const api = getApi();
  const cookie = loadCookie(userDataDir);
  const res = await api.cloudsearch({
    keywords: String(keywords || '').trim(),
    type: 1,
    limit,
    cookie,
  });
  const songs = res?.body?.result?.songs || [];
  return songs.map(normalizeTrack).filter(Boolean);
}

async function getPersonalizedPlaylists(userDataDir, limit = 12) {
  const api = getApi();
  const cookie = loadCookie(userDataDir);
  const res = await api.personalized({ limit, cookie });
  const list = res?.body?.result || [];
  return list.map((p) => ({
    id: p.id,
    name: p.name,
    cover: p.picUrl || '',
    trackCount: p.trackCount || 0,
    playCount: p.playCount || 0,
  }));
}

async function getUserPlaylists(userDataDir, uid) {
  const api = getApi();
  const cookie = loadCookie(userDataDir);
  const res = await api.user_playlist({ uid, limit: 50, cookie });
  const list = res?.body?.playlist || [];
  return list.map((p) => ({
    id: p.id,
    name: p.name,
    cover: p.coverImgUrl || '',
    trackCount: p.trackCount || 0,
    playCount: p.playCount || 0,
  }));
}

async function getPlaylistTracks(userDataDir, id, limit = 100) {
  const api = getApi();
  const cookie = loadCookie(userDataDir);
  const res = await api.playlist_track_all({ id, limit, offset: 0, cookie });
  const songs = res?.body?.songs || [];
  return songs.map(normalizeTrack).filter(Boolean);
}

async function getDailySongs(userDataDir) {
  const api = getApi();
  const cookie = loadCookie(userDataDir);
  if (!cookie) throw new Error('请先扫码登录网易云音乐');
  const res = await api.recommend_songs({ cookie });
  const songs = res?.body?.data?.dailySongs || [];
  return songs.map(normalizeTrack).filter(Boolean);
}

async function getSongUrl(userDataDir, id) {
  const api = getApi();
  const cookie = loadCookie(userDataDir);
  try {
    const res = await api.song_url_v1({ id, level: 'exhigh', cookie });
    const item = res?.body?.data?.[0];
    if (item?.url) {
      return { url: item.url.replace(/^http:\/\//i, 'https://'), br: item.br || 0, level: item.level || '' };
    }
  } catch {}
  const fallback = await api.song_url({ id, br: 320000, cookie });
  const item = fallback?.body?.data?.[0];
  if (!item?.url) return { url: '', br: 0, level: '' };
  return { url: item.url.replace(/^http:\/\//i, 'https://'), br: item.br || 0, level: '' };
}

async function getLyric(userDataDir, id) {
  const api = getApi();
  const cookie = loadCookie(userDataDir);
  const res = await api.lyric({ id, cookie });
  return {
    lrc: res?.body?.lrc?.lyric || '',
    tlyric: res?.body?.tlyric?.lyric || '',
  };
}

module.exports = {
  getStatus,
  qrStart,
  qrCheck,
  logout,
  searchSongs,
  getPersonalizedPlaylists,
  getUserPlaylists,
  getPlaylistTracks,
  getDailySongs,
  getSongUrl,
  getLyric,
};
