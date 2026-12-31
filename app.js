/**
 * 🧹 今日房務整理看板 - 核心邏輯控制 (app.js)
 * 100% 使用「繁體中文（台灣）」進行程式碼邏輯註解與使用者提示。
 */

// 正式清房表已開放持連結者唯讀。整份取得才能同時讀元旦和前一年 12/31。
const WORKBOOK_URL = 'https://docs.google.com/spreadsheets/d/1Oqcy5iB5PuJ4VO8zOxY1cJEMJPzJpt7D73ene3dAs7A';
const DEFAULT_SHEET_URL = WORKBOOK_URL + '/export?format=ods';
const LEGACY_PUBLISHED_PATH = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTTH_CEEBRYiWoKSC28uXLf6m_svyJ-iTimxeY7mj-BgiLhewfvkw_VTgXXKAaJxIMsJyFd7C14VC3Y/pub';

// --- 🔒 安全寫入設定區 (GAS 雲端寫入網址) ---
// 💡 請部署好 Google Apps Script 網頁應用程式後，將產生的「網頁應用程式網址」填在下方！
// 填寫後，管理員即可在網頁端直接編輯負責人與備註，自動寫回 Google Sheets 試算表。
const DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbxoIx6xu3U_0W1I8KVXudjQBVHtrzDMckm1xYnSCRATlCS-5sfzJqyQwaqwoUR-phGB/exec";

// --- 全域變數定義 ---
let currentSelectedDate = taipeiToday();
let lastToday = formatDateToYYYYMMDD(currentSelectedDate);
let schedules = new Map(); // 西元年 → 月份、日期與房務人員
let availableHousekeepers = new Set();
let isMonthlyView = false;
let isDemo = false;
let requestId = 0;
let syncError = '';
let loading = false;

// 莫蘭迪示範排班資料 (以 CSV 格式編寫，方便使用者在未串接時直接預覽功能)
const DEMO_CSV_DATA = `2026	更新日期												5/28																		
1	1	2	3	4	5	6	7	8	9	10	11	12	13	14	15	16	17	18	19	20	21	22	23	24	25	26	27	28	29	30	31
星期	四	五	六	日	一	二	三	四	五	六	日	一	二	三	四	五	六	日	一	二	三	四	五	六	日	一	二	三	四	五	六
202																															
201																												-	-	2	
301																												-	2		
302																									1						
大	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	1	1
小	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	0	1	0	0	0	0	0
人員																										華				華	華
																															
5	1	2	3	4	5	6	7	8	9	10	11	12	13	14	15	16	17	18	19	20	21	22	23	24	25	26	27	28	29	30	31
星期	五	六	日	一	二	三	四	五	六	日	一	二	三	四	五	六	日	一	二	三	四	五	六	日	一	二	三	四	五	六	日
202	-	-	-	1				-	-	-	1		-	1		1	-	-	1	-	1	-	-	-	1			-	-	1	
201	-	-	-	2					-	-	2			-	2		-	-	2	-	-	-	2	-	2			-	-	2	
301	2			2			2		-	-	2		-	2	-	2					2		-	2	-	-	2	-	-	2	-
302	-	-	-	1				-	-	-	1	-	-	-	1	1	-	-	1		-	1		-	-	1		-	-	1	
大	0	1	0	0	2	0	0	1	0	0	0	2	0	0	1	1	1	0	0	1	0	1	0	1	1	1	0	1	0	0	2
小	1	0	0	0	2	0	0	0	0	0	0	2	0	0	1	1	2	0	0	2	0	1	1	0	0	1	1	0	0	0	2
人員	姐	姐			姐			姐				姐			姐	姐	姐			姐		姐	姐	姐	姐	姐	姐	姐			姐`;

// --- DOM 元素宣告 ---
const dateTextEl = document.getElementById('date-text');
const dayOfWeekEl = document.getElementById('day-of-week');
const datePickerEl = document.getElementById('date-picker');
const housekeeperFilterEl = document.getElementById('filter-housekeeper');
const syncStatusEl = document.getElementById('sync-status');
const btnSyncNowEl = document.getElementById('btn-sync-now');
const btnPrevDayEl = document.getElementById('btn-prev-day');
const btnNextDayEl = document.getElementById('btn-next-day');

// 日看板與月看板主容器
const dailyViewContainerEl = document.getElementById('daily-view-container');
const dailyDateSelectorEl = document.getElementById('daily-date-selector');
const monthlyViewContainerEl = document.getElementById('monthly-view-container');
const btnMonthlyToggleEl = document.getElementById('btn-monthly-toggle');

// 日統計儀表板
const statTotalRoomsEl = document.getElementById('stat-total-rooms');
const statLargeCountEl = document.getElementById('stat-large-count');
const statSmallCountEl = document.getElementById('stat-small-count');

// 月統計與月控制
const monthlyLargeCountEl = document.getElementById('monthly-large-count');
const monthlySmallCountEl = document.getElementById('monthly-small-count');
const monthlyMonthSelectEl = document.getElementById('monthly-month-select');
const monthlyHousekeeperSelectEl = document.getElementById('monthly-housekeeper-select');
const monthlyListTitleEl = document.getElementById('monthly-list-title');
const monthlyDaysListEl = document.getElementById('monthly-days-list');

// 房間列表與狀態
const stateMessageEl = document.getElementById('state-message');
const roomCardsGridEl = document.getElementById('room-cards-grid');

// 設定抽屜
const settingsDrawerEl = document.getElementById('settings-drawer');
const btnSettingsToggleEl = document.getElementById('btn-settings-toggle');
const btnSettingsCloseEl = document.getElementById('btn-settings-close');
const drawerOverlayEl = document.getElementById('drawer-overlay');
const inputSheetUrlEl = document.getElementById('input-sheet-url');
const btnSaveSettingsEl = document.getElementById('btn-save-settings');
const btnClearSettingsEl = document.getElementById('btn-clear-settings');

// 示範按鈕與動作
const btnLoadDemoEl = document.getElementById('btn-load-demo');
const btnOpenSettingsHeroEl = document.getElementById('btn-open-settings-hero');

// Toast 提示
const toastEl = document.getElementById('toast');
const toastMessageEl = document.getElementById('toast-message');

// --- 管理員模式與彈窗 DOM 元素 ---
const btnAdminToggleEl = document.getElementById('btn-admin-toggle');
const adminLoginModalEl = document.getElementById('admin-login-modal');
const inputAdminPasswordEl = document.getElementById('input-admin-password');
const btnSubmitLoginEl = document.getElementById('btn-submit-login');
const btnLoginCloseEl = document.getElementById('btn-login-close');

const editRoomModalEl = document.getElementById('edit-room-modal');
const btnEditCloseEl = document.getElementById('btn-edit-close');
const editModalDateEl = document.getElementById('edit-modal-date');
const editModalRoomEl = document.getElementById('edit-modal-room');
const editHousekeeperSelectEl = document.getElementById('edit-housekeeper-select');
const customHousekeeperWrapperEl = document.getElementById('custom-housekeeper-wrapper');
const inputCustomHousekeeperEl = document.getElementById('input-custom-housekeeper');
const inputRoomMemoEl = document.getElementById('input-room-memo');
const btnSaveRoomEditEl = document.getElementById('btn-save-room-edit');
const btnSaveTextEl = document.getElementById('btn-save-text');
const btnSaveLoadingEl = document.getElementById('btn-save-loading');

// --- 系統初始化與事件綁定 ---
document.addEventListener('DOMContentLoaded', () => {
  // 初始化 Lucide 圖標
  lucide.createIcons();

  inputSheetUrlEl.value = configuredSource();
  fetchGoogleSheetData(inputSheetUrlEl.value);

  // 綁定事件監聽器
  btnSettingsToggleEl.addEventListener('click', openSettings);
  btnSettingsCloseEl.addEventListener('click', closeSettings);
  drawerOverlayEl.addEventListener('click', closeSettings);
  btnOpenSettingsHeroEl.addEventListener('click', openSettings);

  btnSaveSettingsEl.addEventListener('click', saveSettings);
  btnClearSettingsEl.addEventListener('click', clearSettings);

  btnLoadDemoEl.addEventListener('click', loadDemoData);
  btnSyncNowEl.addEventListener('click', triggerManualSync);

  // 日/月 看板切換按鈕
  btnMonthlyToggleEl.addEventListener('click', () => toggleViewMode());
  monthlyMonthSelectEl.addEventListener('change', () => {
    const [year, month] = monthlyMonthSelectEl.value.split('-').map(Number);
    currentSelectedDate = new Date(year, month - 1, 1);
    refreshView();
  });
  if (monthlyHousekeeperSelectEl) {
    monthlyHousekeeperSelectEl.addEventListener('change', renderMonthlyOverview);
  }

  // 日期切換按鈕
  btnPrevDayEl.addEventListener('click', () => changeDate(-1));
  btnNextDayEl.addEventListener('click', () => changeDate(1));

  // 日期選擇器變更事件
  datePickerEl.addEventListener('change', (e) => {
    if (e.target.value) {
      currentSelectedDate = new Date(e.target.value + 'T00:00:00');
      refreshView();
    }
  });

  // 📅 日期顯示外框智慧點擊代理（終極跨平台防護）
  const dateDisplayWrapper = document.querySelector('.date-display-wrapper');
  if (dateDisplayWrapper) {
    dateDisplayWrapper.addEventListener('click', () => {
      try {
        if (typeof datePickerEl.showPicker === 'function') {
          datePickerEl.showPicker(); // 呼叫 HTML5 標準 showPicker 強制彈出日期選擇面板
        } else {
          datePickerEl.click();
        }
      } catch (err) {
        datePickerEl.click();
      }
    });
  }

  // 人員篩選變更事件
  housekeeperFilterEl.addEventListener('change', () => {
    renderTodayDashboard();
  });

  // 管理員登入與狀態初始化
  initAdminMode();

  btnAdminToggleEl.addEventListener('click', toggleAdminLogin);
  btnLoginCloseEl.addEventListener('click', () => closeAdminModal());
  btnSubmitLoginEl.addEventListener('click', handleAdminLogin);
  btnEditCloseEl.addEventListener('click', () => closeEditModal());
  btnSaveRoomEditEl.addEventListener('click', saveRoomEditData);

  // 當自訂負責人下拉選單改變時，智慧顯示/隱藏手動輸入框
  editHousekeeperSelectEl.addEventListener('change', (e) => {
    if (e.target.value === '__CUSTOM__') {
      customHousekeeperWrapperEl.classList.remove('hidden');
    } else {
      customHousekeeperWrapperEl.classList.add('hidden');
    }
  });

  updateDateDisplay();

  // 停在「今天」時跟著台灣日期換日，查閱其他日期或正在編輯時不跳走。
  function followToday() {
    const today = taipeiToday();
    if (isDemo || !editRoomModalEl.classList.contains('hidden')) return;
    const todayKey = formatDateToYYYYMMDD(today);
    if (todayKey !== lastToday && formatDateToYYYYMMDD(currentSelectedDate) === lastToday) {
      currentSelectedDate = today;
      refreshView();
    }
    lastToday = todayKey;
  }
  setInterval(followToday, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) followToday();
  });
  setInterval(() => {
    if (!isDemo && !loading) fetchGoogleSheetData(configuredSource(), true);
  }, 300000);
});

// --- 顯示 Toast 提示訊息 ---
function showToast(message) {
  toastMessageEl.textContent = message;
  toastEl.classList.add('show');
  setTimeout(() => {
    toastEl.classList.remove('show');
  }, 3000);
}

// --- 格式化日期輔助函式 ---
function formatDateToYYYYMMDD(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// --- 更新畫面上的日期與星期顯示 ---
function updateDateDisplay() {
  const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const yyyy = currentSelectedDate.getFullYear();
  const mm = String(currentSelectedDate.getMonth() + 1).padStart(2, '0');
  const dd = String(currentSelectedDate.getDate()).padStart(2, '0');

  dateTextEl.textContent = `${yyyy} 年 ${mm} 月 ${dd} 日`;
  dayOfWeekEl.textContent = days[currentSelectedDate.getDay()];
  datePickerEl.value = `${yyyy}-${mm}-${dd}`;
}

// --- 日期加減切換 ---
function changeDate(daysOffset) {
  currentSelectedDate.setDate(currentSelectedDate.getDate() + daysOffset);
  refreshView();
}

// --- 開關設定抽屜 ---
function openSettings() {
  settingsDrawerEl.classList.add('open');
}

function closeSettings() {
  settingsDrawerEl.classList.remove('open');
}

// --- 儲存 Google Sheet 設定 ---
function saveSettings() {
  const url = inputSheetUrlEl.value.trim();
  if (!url) {
    showToast('❌ 請輸入有效的網址！');
    return;
  }

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    showToast('❌ 網址必須以 http:// 或 https:// 開頭！');
    return;
  }

  localStorage.setItem('google_sheet_csv_url', url);
  showToast('💾 設定已儲存，開始同步資料...');
  closeSettings();
  fetchGoogleSheetData(configuredSource());
}

// --- 清除 Google Sheet 設定 ---
function clearSettings() {
  localStorage.removeItem('google_sheet_csv_url');
  inputSheetUrlEl.value = "";
  ++requestId;
  loading = isDemo = false;
  syncError = '';
  schedules.clear();
  refreshView();

  showToast('🗑️ 設定已清除！');
  closeSettings();
  showStateMessage('start');
  updateSyncStatus('error', '未設定試算表連結');
}

// 示範資料只在本機使用，不把模擬操作寫回正式清房表。
function loadDemoData() {
  ++requestId;
  loading = false;
  syncError = '';
  isDemo = true;
  schedules = readSingleYear(DEMO_CSV_DATA);
  currentSelectedDate = new Date(2026, 4, 28);
  refreshView();
  updateSyncStatus('success', '目前使用示範資料');
  showToast('✨ 已載入 2026 年 5 月份示範資料！');
}

function triggerManualSync() {
  fetchGoogleSheetData(configuredSource());
}

// --- 更新同步狀態燈號 ---
function updateSyncStatus(type, message) {
  syncStatusEl.className = 'sync-status';
  syncStatusEl.innerHTML = '';

  const icon = document.createElement('i');
  if (type === 'success') {
    syncStatusEl.classList.add('success');
    icon.setAttribute('data-lucide', 'check-circle');
    syncStatusEl.appendChild(icon);
    syncStatusEl.appendChild(document.createTextNode(' ' + message));
  } else if (type === 'error') {
    syncStatusEl.classList.add('error');
    icon.setAttribute('data-lucide', 'alert-circle');
    syncStatusEl.appendChild(icon);
    syncStatusEl.appendChild(document.createTextNode(' ' + message));
  } else if (type === 'syncing') {
    syncStatusEl.classList.add('syncing');
    icon.setAttribute('data-lucide', 'refresh-cw');
    syncStatusEl.appendChild(icon);
    syncStatusEl.appendChild(document.createTextNode(' ' + message));
  }

  lucide.createIcons();
}

// 設定中的舊發佈連結只含 115 年，同一本表一律改讀全部年度。
function configuredSource() {
  const saved = localStorage.getItem('google_sheet_csv_url')?.trim();
  if (!saved || saved.split('?')[0] === LEGACY_PUBLISHED_PATH ||
      saved.startsWith(WORKBOOK_URL + '/') || saved === WORKBOOK_URL) {
    return DEFAULT_SHEET_URL;
  }
  const edit = saved.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)\/edit/);
  return edit ? 'https://docs.google.com/spreadsheets/d/' + edit[1] + '/export?format=ods' : saved;
}

function taipeiToday() {
  const day = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Taipei'}).format(new Date());
  return new Date(day + 'T00:00:00');
}

function dayAt(date) {
  return schedules.get(date.getFullYear())?.months[date.getMonth() + 1]?.[date.getDate()];
}

function previousDate(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
}

function refreshView() {
  const year = currentSelectedDate.getFullYear();
  availableHousekeepers = new Set(schedules.get(year)?.staff);
  // 前一年最後一晚的房間也可能單獨指定元旦的整理人員。
  const lastNight = dayAt(new Date(year, 0, 0));
  for (const value of Object.values(lastNight?.roomRawValues || {})) {
    collectRoomStaff(value, availableHousekeepers);
  }
  populateHousekeeperDropdown();
  updateDateDisplay();
  if (isMonthlyView) {
    populateMonthDropdown();
    renderMonthlyOverview();
  } else {
    renderTodayDashboard();
  }
}

function missingDataMessage(date) {
  if (syncError) return syncError;
  if (loading) return '正在讀取清房表…';
  const year = date.getFullYear();
  return '讀不到 ' + formatDateToYYYYMMDD(date) + ' 的房況，請確認「' +
    (year - 1911) + '」分頁的 A1 是 ' + year + '，並檢查月份和日期後重新同步。';
}

async function fetchGoogleSheetData(url, isBackground = false) {
  const id = ++requestId;
  loading = true;
  syncError = '';
  if (isDemo || !isBackground) {
    isDemo = false;
    schedules.clear();
    renderTodayDashboard();
    if (isMonthlyView) renderMonthlyOverview();
  }
  updateSyncStatus('syncing', isBackground ? '正在背景自動同步...' : '正在同步雲端資料...');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {cache: 'no-store', credentials: 'omit', signal: controller.signal});
    if (!response.ok) throw new Error('清房表讀取失敗（' + response.status + '）');
    const next = new URL(url).searchParams.get('format') === 'ods'
      ? await readWorkbook(await response.arrayBuffer())
      : readSingleYear(await response.text());
    if (id !== requestId) return;
    if (!next.size) throw new Error('找不到年份正確的分頁');
    schedules = next;
    updateSyncStatus('success', '已同步最新雲端資料');
    if (!isBackground) showToast('✅ 雲端資料同步成功！');
  } catch (error) {
    if (id !== requestId) return;
    schedules.clear();
    console.error('同步失敗', error);
    syncError = '無法讀取清房表，請檢查網路、分頁年份與讀取權限，再按立即同步。';
    updateSyncStatus('error', '雲端同步失敗');
    if (!isBackground) showToast('❌ 同步失敗，請重新同步。');
  } finally {
    clearTimeout(timeout);
    if (id === requestId) {
      loading = false;
      refreshView();
    }
  }
}

// Google 匯出的 ODS 是 ZIP 檔。只讀內容檔，不執行公式，也不用外部解壓縮服務。
async function workbookXml(buffer) {
  const zip = new DataView(buffer);
  const u16 = offset => zip.getUint16(offset, true);
  const u32 = offset => zip.getUint32(offset, true);
  let end = zip.byteLength - 22;
  while (end >= 0 && end >= zip.byteLength - 65557 && u32(end) !== 0x06054b50) end--;
  if (end < 0 || u32(end) !== 0x06054b50) throw new Error('無效的試算表檔案');
  const decoder = new TextDecoder();
  let entry = u32(end + 16);
  for (let i = 0; i < u16(end + 10); i++) {
    if (u32(entry) !== 0x02014b50) break;
    const length = u16(entry + 28);
    const name = decoder.decode(new Uint8Array(buffer, entry + 46, length));
    if (name === 'content.xml') {
      const start = u32(entry + 42);
      if (u32(start) !== 0x04034b50 || u32(entry + 24) > 32000000) break;
      const data = start + 30 + u16(start + 26) + u16(start + 28);
      const bytes = new Uint8Array(buffer, data, u32(entry + 20));
      if (u16(entry + 10) === 0) return decoder.decode(bytes);
      if (u16(entry + 10) !== 8) break;
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).text();
    }
    entry += 46 + length + u16(entry + 30) + u16(entry + 32);
  }
  throw new Error('試算表內容不完整');
}

// 只看 A 至 AF（標題與 31 天）。保留空格位置、續住符號、文字和個別備註。
function sheetRows(table) {
  const rows = [];
  for (const row of table.getElementsByTagName('table:table-row')) {
    const cells = [];
    for (const cell of row.children) {
      if (!['table:table-cell', 'table:covered-table-cell'].includes(cell.tagName)) continue;
      const count = Number(cell.getAttribute('table:number-columns-repeated') || 1);
      const value = Array.from(cell.getElementsByTagName('text:p'), p => p.textContent).join('\n').trim();
      for (let i = 0; i < count && cells.length < 32; i++) cells.push(value);
      if (cells.length === 32) break;
    }
    // 空白列不影響以月份為單位的解析，A1 則必須是工作表的第一格。
    if (!rows.length || cells[0]) rows.push(cells);
  }
  return rows;
}

async function readWorkbook(buffer) {
  const xml = new DOMParser().parseFromString(await workbookXml(buffer), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('試算表格式不正確');
  const years = new Map();
  for (const sheet of xml.getElementsByTagName('table:table')) {
    const name = sheet.getAttribute('table:name');
    if (!/^\d{3}$/.test(name)) continue;
    const year = Number(name) + 1911;
    const rows = sheetRows(sheet);
    if (Number(rows[0]?.[0]) !== year) continue;
    const schedule = parseYear(year, rows);
    if (Object.keys(schedule.months).length) years.set(year, schedule);
  }
  return years;
}

// 相容自訂的單年 CSV 及示範資料，絕不把它套用到其他年份。
function readSingleYear(text) {
  const rows = text.trim().split(/\r?\n/).map(line =>
    line.split(line.includes('\t') ? '\t' : ',').map(cell => cell.trim().replace(/^"|"$/g, '')));
  const year = Number(rows[0][0]);
  if (!/^\d{4}$/.test(rows[0][0])) throw new Error('請在 A1 填入西元年份');
  const schedule = parseYear(year, rows);
  return new Map(Object.keys(schedule.months).length ? [[year, schedule]] : []);
}

function parseYear(year, rows) {
  const schedule = {year, months: {}, staff: new Set()};
  let month;
  let block = [];
  for (const row of rows.slice(1)) {
    const match = row[0]?.match(/^([1-9]|1[0-2])月?$/);
    if (match) {
      if (month) processMonthBlock(schedule, month, block);
      month = Number(match[1]);
      block = [];
    }
    if (month && row[0]) block.push(row);
  }
  if (month) processMonthBlock(schedule, month, block);
  return schedule;
}

function collectRoomStaff(value, staff) {
  const names = value.replace(/[(（[［{｛].*?[)）\]］}｝]/gs, '').slice(1).replace(/^[:：\s-]+/, '');
  names.split(/[\/|、&]/).map(name => name.trim()).filter(Boolean).forEach(name => staff.add(name));
}

/**
 * 💡 智慧解析單一月份區塊的核心邏輯
 * @param {number} month 月份數字 (1-12)
 * @param {Array<Array<string>>} rows 該月份區塊的所有列資料
 */
function processMonthBlock(schedule, month, rows) {
  // 第一列為日期標題 [month, '1', '2', '3', ..., '31']
  const dateHeader = rows[0];

  // 尋找包含「星期」的列
  const weekdayRow = rows.find(r => r[0] === '星期');

  // 大小間數由房況計算。Google 匯出 ODS 時，COUNTIF 可能將同一房間重複計入。
  const staffRow = rows.find(r => r[0] === '人員');

  const roomRows = rows.filter(r => /^\d{3}$/.test(r[0]));
  if (!dateHeader || !roomRows.length) return;
  const lastDay = new Date(schedule.year, month, 0).getDate();
  const days = {};
  for (let colIdx = 1; colIdx < dateHeader.length; colIdx++) {
    const day = Number(dateHeader[colIdx]);
    if (!Number.isInteger(day) || day < 1 || day > lastDay) continue;
    schedule.months[month] = days;
    days[day] = {
      weekday: weekdayRow ? weekdayRow[colIdx] : "",
      todayStaffName: staffRow ? staffRow[colIdx] || "" : "",
      roomRawValues: {} // 儲存房號當天的原始狀態代號 (用於隔日打掃邏輯)
    };

    // 遍歷所有房號列，抓取當天的原始狀態代號
    roomRows.forEach(r => {
      const roomNum = r[0];
      const taskCode = r[colIdx] ? r[colIdx].trim() : "";
      if (taskCode && taskCode !== "0") {
        days[day].roomRawValues[roomNum] = taskCode;
        collectRoomStaff(taskCode, schedule.staff);
      }
    });

    // 整理人員按年度分開收集
    let assignedStaff = staffRow ? staffRow[colIdx] || "" : "";
    if (assignedStaff && assignedStaff !== "-" && assignedStaff !== "/") {
      // 處理多人共用字串，如 "姐/華" 則分割為獨立名字
      const splitStaff = assignedStaff.split(/[\/|、&]/);
      splitStaff.forEach(name => {
        const cleanName = name.trim();
        if (cleanName) schedule.staff.add(cleanName);
      });
    }
  }
}

// --- 動態生成房務人員篩選選單 ---
function populateHousekeeperDropdown() {
  // 先保留第一項 "👤 全部人員"
  const currentVal = housekeeperFilterEl.value;
  housekeeperFilterEl.innerHTML = '<option value="ALL">👤 全部人員</option>';

  const currentMonthlyVal = monthlyHousekeeperSelectEl ? monthlyHousekeeperSelectEl.value : "ALL";
  if (monthlyHousekeeperSelectEl) {
    monthlyHousekeeperSelectEl.innerHTML = '<option value="ALL">👤 全部人員</option>';
  }

  // 將收集到的所有房務員名字依序加入選單中
  Array.from(availableHousekeepers).sort().forEach(name => {
    // 1. 今日日看板的人員篩選
    const option = document.createElement('option');
    option.value = name;
    option.textContent = `👤 ${name}`;
    housekeeperFilterEl.appendChild(option);

    // 2. 月總覽排班表的人員篩選 (加載 null 安全防護)
    if (monthlyHousekeeperSelectEl) {
      const optionMonthly = document.createElement('option');
      optionMonthly.value = name;
      optionMonthly.textContent = `👤 ${name}`;
      monthlyHousekeeperSelectEl.appendChild(optionMonthly);
    }
  });

  // 恢復先前的選擇，避免重置
  if (Array.from(availableHousekeepers).includes(currentVal)) {
    housekeeperFilterEl.value = currentVal;
  }
  if (monthlyHousekeeperSelectEl && Array.from(availableHousekeepers).includes(currentMonthlyVal)) {
    monthlyHousekeeperSelectEl.value = currentMonthlyVal;
  }
}

// --- 畫面狀態顯示控制 ---
function showStateMessage(state, extraInfo = '') {
  stateMessageEl.classList.remove('hidden');
  roomCardsGridEl.classList.add('hidden');

  const titleEl = document.getElementById('state-title');
  const descEl = document.getElementById('state-desc');
  const actionArea = stateMessageEl.querySelector('.state-actions');

  if (state === 'start') {
    titleEl.textContent = '開始使用房務看板';
    descEl.textContent = '請點擊下方按鈕設定您的 Google Sheet CSV 發佈網址，或載入示範資料進行預覽。';
    actionArea.classList.remove('hidden');
  } else if (state === 'no_data') {
    titleEl.textContent = '今日無房務排班資料';
    descEl.textContent = `在 ${formatDateToYYYYMMDD(currentSelectedDate)} 這一天，排班表上沒有安排任何房間整理任務，或是當天被標記為休息。`;
    actionArea.classList.add('hidden');
  } else if (state === 'unavailable') {
    titleEl.textContent = loading ? '正在讀取清房表' : '房務資料未齊';
    descEl.textContent = extraInfo;
    actionArea.classList.add('hidden');
  }
}

// 房務人員和備註可包含引號、換行和符號，顯示或帶入編輯按鈕時必須保持原文。
function escapeHtml(value) {
  const span = document.createElement('span');
  span.textContent = value;
  return span.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// 包含元旦在內，一律以實際房號計算，避免年度分頁首欄的手填統計與卡片不一致。
function countCheckouts(previousDay) {
  const codes = Object.values(previousDay.roomRawValues);
  return {
    large: codes.filter(value => value.startsWith('2')).length,
    small: codes.filter(value => value.startsWith('1')).length
  };
}

// --- 核心渲染：依據日期與篩選條件繪製房務卡片與統計數值 ---
function renderTodayDashboard() {
  const yesterday = previousDate(currentSelectedDate);
  const dayData = dayAt(currentSelectedDate);
  const yesterdayData = dayAt(yesterday);
  if (!dayData || !yesterdayData) {
    statTotalRoomsEl.textContent = statLargeCountEl.textContent = statSmallCountEl.textContent = '—';
    document.getElementById('grid-clean').replaceChildren();
    document.getElementById('grid-stayover').replaceChildren();
    showStateMessage('unavailable', missingDataMessage(dayData ? yesterday : currentSelectedDate));
    return;
  }

  const totals = countCheckouts(yesterdayData);
  statLargeCountEl.textContent = totals.large;
  statSmallCountEl.textContent = totals.small;
  const todayStaff = dayData.todayStaffName || "未分配";

  let todayRooms = [];

  if (yesterdayData && yesterdayData.roomRawValues) {
    Object.entries(yesterdayData.roomRawValues).forEach(([roomNum, rawValue]) => {
      // 智慧解析狀態代號、備註與指定負責人 (例：2:華(12:00退房) 或 1:姐 或 2(加床))
      let memo = "";

      // 1. 提取括號內的備註內容
      const memoMatch = rawValue.match(/[(（[［{｛](.*?)[)）\]］}｝]/);
      if (memoMatch && memoMatch[1]) {
        memo = memoMatch[1].trim();
      }

      // 2. 剔除括號部分，剩餘 "2:華" 或 "2"
      let cleanValue = rawValue.replace(/[(（[［{｛].*?[)）\]］}｝]/g, '').trim();
      const code = cleanValue.charAt(0);

      // 🔍 智慧檢測：判斷這間退房在「今天 Day D」是否有新客人入住 (接房)
      // 若今天 Day D 欄位有任何非空、非 "0" 的代號（如 "-", "1", "2" 等），即代表下午有新客入住！
      let isNewCheckIn = false;
      if (code !== "-" && dayData && dayData.roomRawValues && dayData.roomRawValues[roomNum]) {
        const todayRaw = dayData.roomRawValues[roomNum].trim();
        const todayCode = todayRaw.replace(/[(（[［{｛].*?[)）\]］}｝]/g, '').trim().charAt(0);
        if (todayCode && todayCode !== "0" && todayCode !== "") {
          isNewCheckIn = true;
        }
      }

      // 3. 智慧解析個別房間被指派的負責人 (續住房 "-" 不需分配負責人)
      let assignedStaff = "";
      if (code !== "-") {
        assignedStaff = todayStaff; // 預設使用最下方人員列分配的房務員
        const remains = cleanValue.substring(1).trim();
        if (remains) {
          const parsedName = remains.replace(/^[:：\s-]+/, '').trim();
          if (parsedName) {
            assignedStaff = parsedName;
          }
        }
      } else {
        assignedStaff = ""; // 續住房不分配負責人
      }

      // 解析昨天格子代號對應的今日房務分類
      let taskType = "未知狀態";
      let taskClass = "";

      if (code === "-") {
        taskType = "續住（避免誤入）";
        taskClass = "do-not-enter";
      } else if (code === "1") {
        taskType = "小間退房";
        taskClass = "checkout small";
      } else if (code === "2") {
        taskType = "大間退房";
        taskClass = "checkout large";
      } else {
        taskType = code;
        taskClass = "checkout large";
      }

      todayRooms.push({
        roomNumber: roomNum,
        taskCode: code,
        taskType: taskType,
        taskClass: taskClass,
        housekeeper: assignedStaff, // 指派該房的指定負責人！
        memo: memo,
        isNewCheckIn: isNewCheckIn, // 新增今日是否有新客入住標記
        rawValue: rawValue // 保存原始試算表儲存格資料，方便編輯時拆解
      });
    });
  }

  // 3. 依據選擇的房務人員進行房間過濾
  const selectedHousekeeper = housekeeperFilterEl.value; // 'ALL' 或是特定名字如 '華'

  const filteredRooms = todayRooms.filter(room => {
    if (selectedHousekeeper === 'ALL') {
      return true;
    }
    // 支援模糊比對（例如 "姐/華" 當選取 "華" 或 "姐" 時都能篩選出來）
    return room.housekeeper.includes(selectedHousekeeper);
  });

  // 區分「需整理退房」與「續住房間」
  const cleanRooms = filteredRooms.filter(r => r.taskCode === "1" || r.taskCode === "2");
  const stayoverRooms = filteredRooms.filter(r => r.taskCode === "-");

  // 統計總整理間數為「退房打掃間數」
  statTotalRoomsEl.textContent = cleanRooms.length;

  // 4. 判斷是否有任何房間資訊
  if (filteredRooms.length === 0) {
    document.getElementById('grid-clean').replaceChildren();
    document.getElementById('grid-stayover').replaceChildren();
    showStateMessage('no_data');
    return;
  }

  // 隱藏狀態訊息，顯示房間卡片網格
  stateMessageEl.classList.add('hidden');
  roomCardsGridEl.classList.remove('hidden');

  // 取得分區容器
  const gridCleanEl = document.getElementById('grid-clean');
  const gridStayoverEl = document.getElementById('grid-stayover');
  const containerCleanEl = document.getElementById('container-clean');
  const containerStayoverEl = document.getElementById('container-stayover');

  gridCleanEl.innerHTML = '';
  gridStayoverEl.innerHTML = '';

  document.getElementById('count-clean').textContent = cleanRooms.length;
  document.getElementById('count-stayover').textContent = stayoverRooms.length;

  // 顯示/隱藏打掃分區
  if (cleanRooms.length === 0) {
    containerCleanEl.classList.add('hidden');
  } else {
    containerCleanEl.classList.remove('hidden');
    // 動態產生退房打掃卡片
    cleanRooms.forEach(room => {
      const card = document.createElement('div');

      // 智慧判定負責人名字並加入對應的 class
      let staffClass = 'staff-other';
      if (room.housekeeper.includes('姐')) {
        staffClass = 'staff-jie';
      } else if (room.housekeeper.includes('華')) {
        staffClass = 'staff-hua';
      } else if (!room.housekeeper || room.housekeeper === '未分配' || room.housekeeper === '-') {
        staffClass = '';
      }

      card.className = `room-card ${room.taskClass} ${staffClass}`.trim();

      // 智慧圖案配置：大間房為 home (🏠)，小間房為 bed (🛏️)
      const iconName = room.taskClass.includes('large') ? 'home' : 'bed';

      // 取得負責人的莫蘭迪專屬配色 (含任意新員工的動態莫蘭迪配色)
      const staffColor = getHousekeeperColorStyle(room.housekeeper);
      const staffStyleAttr = staffColor
        ? `style="background-color: ${staffColor.bg} !important; color: ${staffColor.text} !important; border: 1px solid ${staffColor.border} !important;"`
        : '';

      card.innerHTML = `
        <div class="room-main-info">
          <div class="room-number-badge">${room.roomNumber}</div>
          <div class="room-type-badge">
            <span class="type-label">
              <i data-lucide="${iconName}"></i>
              <span>${room.taskType}</span>
            </span>
            <div class="room-meta">
              <span class="meta-housekeeper" ${staffStyleAttr}>
                <i data-lucide="user"></i>
                <span>負責人：${escapeHtml(room.housekeeper)}</span>
              </span>
              ${room.isNewCheckIn ? `
                <span class="meta-checkin">
                  <i data-lucide="key-round"></i>
                  <span>今日新入住</span>
                </span>
              ` : ''}
              ${room.memo ? `
                <span class="meta-memo">
                  <i data-lucide="message-square"></i>
                  <span>備註：${escapeHtml(room.memo)}</span>
                </span>
              ` : ''}
            </div>
          </div>
        </div>
        <div class="room-status-indicator">
          <span class="status-badge">今日打掃</span>
          <button class="btn-edit-room btn-edit-room-trigger" 
                  data-room="${room.roomNumber}" 
                  data-housekeeper="${escapeHtml(room.housekeeper)}"
                  data-memo="${escapeHtml(room.memo)}"
                  data-raw-value="${escapeHtml(room.rawValue || room.taskCode)}"
                  title="編輯房務資料">
            <i data-lucide="edit-3"></i>
          </button>
        </div>
      `;
      gridCleanEl.appendChild(card);
    });
  }

  // 顯示/隱藏續住防誤入分區
  if (stayoverRooms.length === 0) {
    containerStayoverEl.classList.add('hidden');
  } else {
    containerStayoverEl.classList.remove('hidden');
    // 動態產生續住防誤入卡片
    stayoverRooms.forEach(room => {
      const card = document.createElement('div');
      card.className = `room-card ${room.taskClass}`;

      const iconName = "shield-alert"; // 警示盾牌圖示

      card.innerHTML = `
        <div class="room-main-info">
          <div class="room-number-badge">${room.roomNumber}</div>
          <div class="room-type-badge">
            <span class="type-label">
              <i data-lucide="${iconName}"></i>
              <span>${room.taskType}</span>
            </span>
            <div class="room-meta">
              ${room.memo ? `
                <span class="meta-memo">
                  <i data-lucide="message-square"></i>
                  <span>備註：${escapeHtml(room.memo)}</span>
                </span>
              ` : ''}
            </div>
          </div>
        </div>
        <div class="room-status-indicator">
          <span class="status-badge">避免誤入</span>
          <button class="btn-edit-room btn-edit-room-trigger" 
                  data-room="${room.roomNumber}" 
                  data-housekeeper="${escapeHtml(room.housekeeper)}"
                  data-memo="${escapeHtml(room.memo)}"
                  data-raw-value="${escapeHtml(room.rawValue || room.taskCode)}"
                  title="編輯房務資料">
            <i data-lucide="edit-3"></i>
          </button>
        </div>
      `;
      gridStayoverEl.appendChild(card);
    });
  }

  // 重新渲染新插入 DOM 的 Lucide 圖標
  lucide.createIcons();

  // 綁定編輯按鈕點擊事件
  bindRoomEditClickEvents();
}

// --- ⚙️ 月總覽視圖核心控制邏輯 ---

/**
 * 🔄 切換日看板與月總覽看板
 * @param {boolean|null} forceState 強制設定視圖狀態（true: 月總覽, false: 日看板）
 */
function toggleViewMode(forceState = null) {
  isMonthlyView = forceState !== null ? forceState : !isMonthlyView;

  if (isMonthlyView) {
    // 隱藏日看板相關容器
    dailyViewContainerEl.classList.add('hidden');
    dailyDateSelectorEl.classList.add('hidden');

    // 顯示月總覽容器
    monthlyViewContainerEl.classList.remove('hidden');

    // 更改切換按鈕的圖標為日曆/卡片切換
    btnMonthlyToggleEl.innerHTML = '<i data-lucide="layout-grid"></i>';
    btnMonthlyToggleEl.title = "切換回日打掃卡片";

    // 載入月份選單與數據明細
    populateMonthDropdown();
    renderMonthlyOverview();

    showToast('📅 已開啟月份排班總覽');
  } else {
    // 顯示日看板容器
    dailyViewContainerEl.classList.remove('hidden');
    dailyDateSelectorEl.classList.remove('hidden');

    // 隱藏月總覽容器
    monthlyViewContainerEl.classList.add('hidden');

    // 恢復切換按鈕圖標
    btnMonthlyToggleEl.innerHTML = '<i data-lucide="calendar-days"></i>';
    btnMonthlyToggleEl.title = "切換月分總覽";

    // 重新繪製今日打掃看板
    renderTodayDashboard();
  }

  // 重新繪製圖標
  lucide.createIcons();
}

// 沿用原本的月份選單，只在選項加上年度，讓兩年的同一個月可以分開選。
function populateMonthDropdown() {
  const activeYear = currentSelectedDate.getFullYear();
  const activeMonth = currentSelectedDate.getMonth() + 1;
  const years = new Set([...schedules.keys(), activeYear]);
  monthlyMonthSelectEl.replaceChildren();
  for (const year of [...years].sort((a, b) => b - a)) {
    const months = new Set(Object.keys(schedules.get(year)?.months || {}).map(Number));
    if (year === activeYear) months.add(activeMonth);
    for (const month of [...months].sort((a, b) => a - b)) {
      const option = document.createElement('option');
      option.value = year + '-' + month;
      option.textContent = (year - 1911) + '年' + month + '月';
      monthlyMonthSelectEl.appendChild(option);
    }
  }
  monthlyMonthSelectEl.value = activeYear + '-' + activeMonth;
}

/**
 * 📊 渲染整個月的日期、星期、大/小數量與負責人員清單 (支援人員過濾與專屬班表)
 */
function renderMonthlyOverview() {
  const year = currentSelectedDate.getFullYear();
  const selectedMonth = currentSelectedDate.getMonth() + 1;
  const selectedHousekeeper = monthlyHousekeeperSelectEl.value;
  const label = (year - 1911) + ' 年 ' + selectedMonth + ' 月排班明細';
  monthlyListTitleEl.textContent = selectedHousekeeper === 'ALL'
    ? label : label + ' (👤 ' + selectedHousekeeper + ' 的個人專屬班表)';
  let missingDate = null;
  const daysInMonth = new Date(year, selectedMonth, 0).getDate();

  let totalLarge = 0;
  let totalSmall = 0;

  monthlyDaysListEl.innerHTML = '';

  // 2. 獲取今天系統時間的日期，供「今日標記」使用
  const today = taipeiToday();
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();

  // 3. 循序生成 1 號到當月最後一天的清單
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, selectedMonth - 1, d);
    const yesterdayDate = previousDate(date);
    const dayData = dayAt(date);
    const yesterdayData = dayAt(yesterdayDate);
    if (!dayData || !yesterdayData) {
      if (!missingDate) missingDate = dayData ? yesterdayDate : date;
      continue;
    }
    const weekday = getWeekdayName(year, selectedMonth, d);
    const todayStaff = dayData.todayStaffName || "";

    let dayLargeCount = 0;
    let daySmallCount = 0;
    let hasCleanTasks = false;
    const checkInRooms = []; // 🔍 新增：用來收集當日有新客入住的房號名單

    // 🧹 收集當天所有實際參與打掃的人員 (進行去重複，支援預設值班人員與個別房間指定負責人)
    const dayActualStaffs = new Set();
    if (todayStaff && todayStaff !== "-" && todayStaff !== "/") {
      todayStaff.split(/[\/|、&]/).forEach(name => {
        const cleanName = name.trim();
        if (cleanName) dayActualStaffs.add(cleanName);
      });
    }

    // 分析當天有哪些打掃房間歸屬給被篩選的人員
    if (yesterdayData && yesterdayData.roomRawValues) {
      Object.entries(yesterdayData.roomRawValues).forEach(([roomNum, rawValue]) => {
        // 剔除括號部分，剩餘 "2:華" 或 "2"
        let cleanValue = rawValue.replace(/[(（[［{｛].*?[)）\]］}｝]/g, '').trim();
        const code = cleanValue.charAt(0);

        // 智慧提取房間格子中的指定負責人
        let assignedStaff = todayStaff;
        const remains = cleanValue.substring(1).trim();
        if (remains) {
          const parsedName = remains.replace(/^[:：\s-]+/, '').trim();
          if (parsedName) {
            assignedStaff = parsedName;
          }
        }

        // 判斷是否為大/小退房打掃
        const isLarge = code === "2" || (code !== "1" && code !== "-");
        const isSmall = code === "1";

        if (code === "1" || code === "2" || (code !== "-")) {
          // 過濾篩選
          if (selectedHousekeeper === 'ALL' || assignedStaff.includes(selectedHousekeeper)) {
            hasCleanTasks = true;
            if (isLarge) dayLargeCount++;
            if (isSmall) daySmallCount++;

            // 💡 若該打掃房間有指派特定的指定負責人，將其加入當天實際打掃人員集合中
            if (assignedStaff && assignedStaff !== "未分配" && assignedStaff !== "-" && assignedStaff !== "/") {
              assignedStaff.split(/[\/|、&]/).forEach(name => {
                const cleanName = name.trim();
                if (cleanName) dayActualStaffs.add(cleanName);
              });
            }

            // 🔍 智慧判斷這間退房在「今天 Day D」是否有新客入住 (接房)
            let isRoomNewCheckIn = false;
            if (dayData && dayData.roomRawValues && dayData.roomRawValues[roomNum]) {
              const todayRaw = dayData.roomRawValues[roomNum].trim();
              const todayCode = todayRaw.replace(/[(（[［{｛].*?[)）\]］}｝]/g, '').trim().charAt(0);
              if (todayCode && todayCode !== "0" && todayCode !== "") {
                isRoomNewCheckIn = true;
              }
            }

            if (isRoomNewCheckIn) {
              checkInRooms.push(roomNum); // 加入當日接房房號名單
            }
          }
        }
      });
    }

    // 決定此行在列表上顯示的負責人名單 (支援多重徽章並列)
    let staffsToDisplay = [];
    if (selectedHousekeeper === 'ALL') {
      staffsToDisplay = Array.from(dayActualStaffs);
    } else {
      // 篩選特定人員時，只顯示該特定人員 (前提是他在當天實際有打掃任務名單中)
      if (Array.from(dayActualStaffs).some(s => s.includes(selectedHousekeeper))) {
        staffsToDisplay = [selectedHousekeeper];
      } else {
        staffsToDisplay = [];
      }
    }

    // 💡 智慧過濾：
    // 如果是篩選特定人員，且該人員當天「完全沒有打掃工作」，則直接過濾不顯示！
    if (selectedHousekeeper !== 'ALL' && !hasCleanTasks) {
      continue;
    }

    // 如果是顯示「全部人員」，當天沒有任何打掃工作且沒人值班，也過濾不顯示
    if (selectedHousekeeper === 'ALL' && dayLargeCount === 0 && daySmallCount === 0 && dayActualStaffs.size === 0) {
      continue;
    }

    // 累計篩選出的月份總量
    totalLarge += dayLargeCount;
    totalSmall += daySmallCount;

    // 4. 動態創建列表列
    const row = document.createElement('div');
    row.className = 'monthly-row';

    // 標記「今天」的發光背景
    if (d === todayDay && selectedMonth === todayMonth && year === todayYear) {
      row.classList.add('is-today');
    }

    // 判斷是否為週末，給予週末標色
    const isWeekend = weekday === '六' || weekday === '日' || weekday === 'Sat' || weekday === 'Sun';
    const weekendClass = isWeekend ? 'weekend' : '';

    // 5. 繪製列的 HTML 結構 (支援多重人員專屬莫蘭迪氣泡徽章並列，優雅極致)
    let staffBadgesHTML = "";
    if (staffsToDisplay.length > 0) {
      staffBadgesHTML = staffsToDisplay.map(staff => {
        const staffColor = getHousekeeperColorStyle(staff);
        const staffStyleAttr = staffColor
          ? `style="background-color: ${staffColor.bg} !important; color: ${staffColor.text} !important; border: 1px solid ${staffColor.border} !important; display: inline-block; margin-right: 4px; margin-bottom: 2px;"`
          : 'style="display: inline-block; margin-right: 4px; margin-bottom: 2px;"';
        return `<span class="monthly-staff-badge" ${staffStyleAttr}>${escapeHtml(staff)}</span>`;
      }).join('');
    } else {
      staffBadgesHTML = `<span style="color:#b5af9f;">-</span>`;
    }

    // 🔍 排序房號並生成新入住 HTML 鑰匙徽章氣泡
    checkInRooms.sort();
    let checkInHTML = "";
    if (checkInRooms.length > 0) {
      checkInHTML = `
        <span class="mini-checkin-badge">
          <i data-lucide="key-round"></i>
          <span>${checkInRooms.join('/')}</span>
        </span>
      `;
    } else {
      checkInHTML = `<span style="color:#c0b8ac; font-size:0.75rem;">-</span>`;
    }

    row.innerHTML = `
      <div class="col-date">
        <span>${selectedMonth}/${String(d).padStart(2, '0')}</span>
        <span class="monthly-weekday-badge ${weekendClass}">${weekday}</span>
      </div>
      <div class="col-staff">
        ${staffBadgesHTML}
      </div>
      <div class="col-count">
        <span class="mini-count-badge large ${dayLargeCount === 0 ? 'zero' : ''}">
          <i data-lucide="home" style="width:10px;height:10px;"></i> 大 ${dayLargeCount}
        </span>
        <span class="mini-count-badge small ${daySmallCount === 0 ? 'zero' : ''}">
          <i data-lucide="bed" style="width:10px;height:10px;"></i> 小 ${daySmallCount}
        </span>
      </div>
      <div class="col-checkin">
        ${checkInHTML}
      </div>
    `;

    // 6. 智慧聯動：點選此列，自動變更日期並切換回日看板
    row.addEventListener('click', () => {
      currentSelectedDate = new Date(year, selectedMonth - 1, d);
      updateDateDisplay();
      toggleViewMode(false);
      showToast(`📅 已為您切換至 ${selectedMonth}月${d}日 看板！`);
    });

    monthlyDaysListEl.appendChild(row);
  }

  // 資料不齊時保留可查的明細，避免將部分合計誤認成整月總數。
  if (missingDate) {
    const warning = document.createElement('p');
    warning.textContent = missingDataMessage(missingDate);
    monthlyDaysListEl.prepend(warning);
  }
  monthlyLargeCountEl.textContent = missingDate ? '—' : totalLarge;
  monthlySmallCountEl.textContent = missingDate ? '—' : totalSmall;

  // 重新渲染 Lucide 圖標
  lucide.createIcons();
}

/**
 * 📅 輔助計算給定日期的星期字串（防呆用，以防試算表當天沒提供星期欄位）
 */
function getWeekdayName(year, month, day) {
  const days = ['日', '一', '二', '三', '四', '五', '六'];
  const date = new Date(year, month - 1, day);
  return days[date.getDay()];
}

/**
 * 🎨 依據負責人姓名智慧生成專屬的莫蘭迪配色
 * 姐與華使用固定的招牌配色，其他人員則透過名字雜湊值動態產生專屬且固定的柔和莫蘭迪色。
 * @param {string} name 負責人名字
 * @returns {Object} 包含背景色 (bg)、文字色 (text) 與邊框色 (border) 的樣式對象
 */
function getHousekeeperColorStyle(name) {
  if (!name || name === '未分配' || name === '-') {
    return null; // 不做特定配色，沿用預設
  }

  // 1. 姐 的招牌配色：莫蘭迪優雅鼠尾草綠 (Muted Sage Green)
  if (name.includes('姐')) {
    return {
      bg: '#e2f0d5',
      text: '#3b5229',
      border: '#d3e6c3'
    };
  }

  // 2. 華 的招牌配色：莫蘭迪溫潤燕麥黃 (Muted Oatmeal Yellow)
  if (name.includes('華')) {
    return {
      bg: '#f5edd3',
      text: '#634d28',
      border: '#ebdcb8'
    };
  }

  // 3. 其他人員：透過雜湊演算法自動生成專屬且固定的莫蘭迪配色
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }

  // 色相 (Hue) 分布在 360 度，為了與綠色（90-140）和黃色（45-75）做出區隔
  // 我們可以使用雜湊值去計算色相，並做適當的偏移分布
  let hue = Math.abs(hash) % 360;
  if (hue >= 40 && hue <= 150) {
    // 避開綠色與黃色區間，往冷色調或粉紅色調偏移
    hue = (hue + 110) % 360;
  }

  // 莫蘭迪配色黃金法則：低飽和度 (40-48%)、高亮度 (88-92%) 呈現極簡高雅感
  const bg = `hsl(${hue}, 44%, 90%)`;
  const border = `hsl(${hue}, 38%, 82%)`;
  const text = `hsl(${hue}, 46%, 26%)`; // 確保深色字，對比清晰好讀

  return { bg, border, text };
}

// ==========================================================================
// 🔐 管理員模式與直接編輯 API 連動邏輯 (Admin Mode & Google Sheets API)
// ==========================================================================

/**
 * 🔐 初始化管理員狀態，檢查本地是否儲存過密碼
 */
function initAdminMode() {
  const savedPassword = localStorage.getItem('admin_password');
  if (savedPassword) {
    document.body.classList.add('admin-mode');
    updateAdminButtonUI(true);
  } else {
    document.body.classList.remove('admin-mode');
    updateAdminButtonUI(false);
  }
}

/**
 * 🔒 更新管理員鎖頭按鈕的 UI 樣式與圖標
 * @param {boolean} isUnlocked 是否為已解鎖狀態
 */
function updateAdminButtonUI(isUnlocked) {
  if (isUnlocked) {
    btnAdminToggleEl.classList.add('unlocked');
    btnAdminToggleEl.innerHTML = '<i data-lucide="unlock"></i>';
    btnAdminToggleEl.title = "🔓 管理員模式 (點選登出)";
  } else {
    btnAdminToggleEl.classList.remove('unlocked');
    btnAdminToggleEl.innerHTML = '<i data-lucide="lock"></i>';
    btnAdminToggleEl.title = "🔐 管理員登入";
  }
  lucide.createIcons();
}

/**
 * 🔑 切換管理員鎖頭（登入或登出）
 */
function toggleAdminLogin() {
  const savedPassword = localStorage.getItem('admin_password');
  if (savedPassword) {
    // 已登入狀態，點選即登出
    localStorage.removeItem('admin_password');
    initAdminMode();
    showToast('🔒 已安全登出管理員模式');
    renderTodayDashboard(); // 重新渲染以隱藏所有編輯按鈕
  } else {
    // 未登入狀態，開啟登入彈窗
    adminLoginModalEl.classList.remove('hidden');
    inputAdminPasswordEl.value = '';
    setTimeout(() => inputAdminPasswordEl.focus(), 100);
  }
}

/**
 * ❌ 關閉管理員登入彈窗
 */
function closeAdminModal() {
  adminLoginModalEl.classList.add('hidden');
}

/**
 * 📝 送出管理員密碼驗證
 */
function handleAdminLogin() {
  const password = inputAdminPasswordEl.value.trim();
  if (!password) {
    showToast('❌ 請輸入密碼！');
    return;
  }

  // 記錄密碼在 localStorage 達到長期免登入效果
  localStorage.setItem('admin_password', password);
  initAdminMode();
  closeAdminModal();
  showToast('🔓 密碼驗證完成，已啟用管理員編輯模式！');
  renderTodayDashboard(); // 重新繪製以浮現編輯按鈕
}

/**
 * ✏️ 綁定房間卡片上的編輯按鈕事件
 */
function bindRoomEditClickEvents() {
  const editButtons = document.querySelectorAll('.btn-edit-room-trigger');
  editButtons.forEach(btn => {
    // 移除舊的監聽器防止重複綁定
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);

    newBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // 阻止卡片本身的點擊行為

      const roomNum = newBtn.getAttribute('data-room');
      const housekeeper = newBtn.getAttribute('data-housekeeper');
      const memo = newBtn.getAttribute('data-memo');
      const rawValue = newBtn.getAttribute('data-raw-value');

      openEditModal(roomNum, housekeeper, memo, rawValue);
    });
  });
}

/**
 * 🎨 開啟編輯彈窗並填入預設資料
 */
function openEditModal(roomNum, housekeeper, memo, rawValue) {
  editModalRoomEl.textContent = roomNum;
  editModalDateEl.textContent = formatDateToYYYYMMDD(currentSelectedDate);

  // 預設負責人員名單（自動去重複）
  editHousekeeperSelectEl.innerHTML = '';

  const staffs = new Set(['姐', '華']);
  availableHousekeepers.forEach(name => {
    if (name && name !== '未分配' && name !== '-') {
      staffs.add(name);
    }
  });

  // 未分配選項
  const noneOpt = document.createElement('option');
  noneOpt.value = '未分配';
  noneOpt.textContent = '👤 未分配';
  editHousekeeperSelectEl.appendChild(noneOpt);

  staffs.forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = `👤 ${name}`;
    editHousekeeperSelectEl.appendChild(opt);
  });

  // 手動輸入選項
  const customOpt = document.createElement('option');
  customOpt.value = '__CUSTOM__';
  customOpt.textContent = '✍️ 手動輸入新人員...';
  editHousekeeperSelectEl.appendChild(customOpt);

  // 智慧預設選取狀態
  const currentStaff = housekeeper ? housekeeper.trim() : '';
  if (!currentStaff || currentStaff === '未分配' || currentStaff === '-') {
    editHousekeeperSelectEl.value = '未分配';
    customHousekeeperWrapperEl.classList.add('hidden');
    inputCustomHousekeeperEl.value = '';
  } else if (staffs.has(currentStaff)) {
    editHousekeeperSelectEl.value = currentStaff;
    customHousekeeperWrapperEl.classList.add('hidden');
    inputCustomHousekeeperEl.value = '';
  } else {
    // 該房間指定了列表外的人，開啟手動輸入
    editHousekeeperSelectEl.value = '__CUSTOM__';
    customHousekeeperWrapperEl.classList.remove('hidden');
    inputCustomHousekeeperEl.value = currentStaff;
  }

  // 預設填入備註
  inputRoomMemoEl.value = memo ? memo.trim() : '';

  // 將房間與原始值暫存在按鈕上
  btnSaveRoomEditEl.setAttribute('data-room', roomNum);
  btnSaveRoomEditEl.setAttribute('data-raw-value', rawValue || '');

  // 顯示彈窗
  editRoomModalEl.classList.remove('hidden');
}

/**
 * ❌ 關閉編輯彈窗
 */
function closeEditModal() {
  editRoomModalEl.classList.add('hidden');
}

/**
 * 💾 儲存編輯結果並發送 API 請求
 */
function saveRoomEditData() {
  const roomNum = btnSaveRoomEditEl.getAttribute('data-room');
  const rawValue = btnSaveRoomEditEl.getAttribute('data-raw-value');

  // 取得負責人名字
  let housekeeper = editHousekeeperSelectEl.value;
  if (housekeeper === '__CUSTOM__') {
    housekeeper = inputCustomHousekeeperEl.value.trim();
  }
  if (housekeeper === '未分配') {
    housekeeper = '';
  }

  // 取得備註
  const memo = inputRoomMemoEl.value.trim();

  // 提取原始狀態碼 (2: 大間, 1: 小間, -: 續住)
  const code = rawValue && rawValue.length > 0 ? rawValue.charAt(0) : '2';

  // 智慧日期偏移：看板上的「今日打掃」(Day D)，在試算表上其實是修改「昨日」(Day D-1) 的儲存格！
  const targetDate = previousDate(currentSelectedDate);
  const targetDateStr = formatDateToYYYYMMDD(targetDate);
  const sheetName = String(targetDate.getFullYear() - 1911);
  if (editModalDateEl.textContent !== formatDateToYYYYMMDD(currentSelectedDate) ||
      !dayAt(currentSelectedDate) || dayAt(targetDate)?.roomRawValues[roomNum] !== rawValue) {
    showToast('房況或日期已變更，請關閉後重新選取房間。');
    return;
  }
  if (!isDemo && configuredSource() !== DEFAULT_SHEET_URL) {
    showToast('自訂資料來源僅供查閱，請至對應試算表編輯。');
    return;
  }

  // 💡 模擬示範模式：如果沒有填寫 GAS 寫入網址，則以模擬方式在前端進行示範更新
  if (isDemo || !DEFAULT_GAS_URL || DEFAULT_GAS_URL === "您的_GAS_網頁應用程式網址" || DEFAULT_GAS_URL.trim() === "") {
    simulateDemoSave(targetDateStr, roomNum, code, housekeeper, memo);
    return;
  }

  // 組合要寫入儲存格的完整字串，例如 2:華(12:00退房)
  let newValue = code;
  if (code === '-') {
    if (memo) newValue = `-(${memo})`;
  } else {
    if (housekeeper && memo) {
      newValue = `${code}:${housekeeper}(${memo})`;
    } else if (housekeeper) {
      newValue = `${code}:${housekeeper}`;
    } else if (memo) {
      newValue = `${code}(${memo})`;
    }
  }

  // 顯示 Loading 狀態
  btnSaveTextEl.classList.add('hidden');
  btnSaveLoadingEl.classList.remove('hidden');
  btnSaveRoomEditEl.disabled = true;

  const password = localStorage.getItem('admin_password') || '';

  // 發送 POST 至 Google Apps Script (使用 text/plain 以最佳化 CORS 跨網域傳輸)
  fetch(DEFAULT_GAS_URL, {
    method: 'POST',
    mode: 'cors',
    headers: {
      'Content-Type': 'text/plain'
    },
    body: JSON.stringify({
      password: password,
      date: targetDateStr,
      sheetName,
      expectedValue: rawValue,
      room: roomNum,
      newValue: newValue
    })
  })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP 錯誤 ${res.status}`);
      return res.json();
    })
    .then(data => {
      if (data.success && data.verified && data.sheetName === sheetName &&
          data.date === targetDateStr && data.room === roomNum) {
        showToast(`💾 已確認 ${sheetName} 年 ${roomNum} 房儲存成功。`);
        closeEditModal();

        const previous = dayAt(targetDate);
        if (previous) previous.roomRawValues[roomNum] = newValue;
        refreshView();
        fetchGoogleSheetData(configuredSource(), true);
      } else {
        const message = data.error || '未確認寫入位置，請先核對試算表。';
        showToast(`❌ ${message}`);
        if (message.includes('安全驗證失敗') || message.includes('密碼')) {
          // 若密碼錯誤，則清除本地儲存，引導重新登入
          localStorage.removeItem('admin_password');
          initAdminMode();
        }
      }
    })
    .catch(err => {
      console.error(err);
      showToast('❌ 雲端儲存失敗，請確認網路連線或管理員密碼是否正確！');
    })
    .finally(() => {
      btnSaveTextEl.classList.remove('hidden');
      btnSaveLoadingEl.classList.add('hidden');
      btnSaveRoomEditEl.disabled = false;
    });
}

/**
 * 💡 模擬 Demo 模式下的寫入，方便使用者在沒有串接雲端時預覽直接更新的效果
 */
function simulateDemoSave(targetDateStr, roomNum, code, housekeeper, memo) {
  btnSaveTextEl.classList.add('hidden');
  btnSaveLoadingEl.classList.remove('hidden');
  btnSaveRoomEditEl.disabled = true;

  setTimeout(() => {
    // 組合新字串
    let newValue = code;
    if (code === '-') {
      if (memo) newValue = `-(${memo})`;
    } else {
      if (housekeeper && memo) {
        newValue = `${code}:${housekeeper}(${memo})`;
      } else if (housekeeper) {
        newValue = `${code}:${housekeeper}`;
      } else if (memo) {
        newValue = `${code}(${memo})`;
      }
    }

    // 更新本地快照
    const target = dayAt(new Date(targetDateStr + 'T00:00:00'));
    if (target && isDemo) target.roomRawValues[roomNum] = newValue;

    showToast(`💾 [示範模式] 已模擬更新！房號 ${roomNum} 的資料已更新。`);
    closeEditModal();
    renderTodayDashboard(); // 直接重繪以呈現最新內容！

    btnSaveTextEl.classList.remove('hidden');
    btnSaveLoadingEl.classList.add('hidden');
    btnSaveRoomEditEl.disabled = false;
  }, 700);
}
