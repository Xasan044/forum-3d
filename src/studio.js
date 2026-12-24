import { catalog, readEvent, parseEvent, MAX_BYTES, DRAFT_KEY } from './format.js';
import { drawPlan } from './plan.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const en = params.get('lang') === 'en';
const t = (uz, english) => (en ? english : uz);
const text = (data) => JSON.stringify(data, null, 2);
const round = (n) => Math.round(n * 100) / 100;
let data,
  level = 0,
  item = '',
  tab = 'details',
  dirty = false,
  timer,
  list;
const history = [];
const floor = () => data.floors[level];
const current = () =>
  item.startsWith('s:') ? floor().stands[Number(item.slice(2))] : data.staff.find((s) => s.id === item);
const options = (el, pairs, value) => {
  el.replaceChildren(...pairs.map(([key, name]) => new Option(name, key, false, key === value)));
};
function message(value = '', error = false) {
  clearTimeout(timer);
  $('message').textContent = value;
  $('message').classList.toggle('error', error);
  if (value)
    timer = setTimeout(
      () => {
        $('message').textContent = '';
      },
      error ? 9000 : 3800,
    );
}
function ready() {
  if (!dirty) return true;
  message(
    t(
      'Avval JSON o‘zgarishlarini qo‘llang yoki bekor qiling.',
      'Apply or discard your JSON edits first.',
    ),
    true,
  );
  return false;
}
function save() {
  try {
    sessionStorage.setItem(DRAFT_KEY, text(data));
    return true;
  } catch {
    message(
      t('Oynada saqlanmadi. JSON yuklab oling.', 'Tab storage unavailable. Download the JSON.'),
      true,
    );
    return false;
  }
}
function switchTab(next) {
  if (!ready()) return;
  tab = next;
  for (const button of document.querySelectorAll('[data-tab]')) {
    $(button.dataset.tab).hidden = button.dataset.tab !== tab;
    button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
  }
  if (tab === 'code') $('json').value = text(data);
}
function edit(fn) {
  if (!ready()) return;
  const before = { value: text(data), level, item };
  try {
    fn();
    data = parseEvent(text(data));
    if (before.value !== text(data)) {
      history.push(before);
      if (history.length > 20) history.shift();
    }
    message();
    save();
  } catch (error) {
    data = JSON.parse(before.value);
    level = before.level;
    item = before.item;
    message(error.message, true);
  }
  render();
}
function unique(prefix, items) {
  let i = 1;
  while (items.some((v) => v.id === prefix + i)) i++;
  return prefix + i;
}
function choose(id) {
  if (!ready()) return;
  item = id;
  switchTab('items');
  render();
}
function place(x, y) {
  if (!current() || !ready()) return;
  edit(() => {
    const o = current();
    if (item.startsWith('s:')) Object.assign(o, { x, y });
    else {
      const [a, b] = o.path[0];
      o.path = o.path.map(([u, v]) => [round(u + x - a), round(v + y - b)]);
    }
  });
}
function render() {
  $('title').textContent = data.name;
  options(
    $('floor'),
    data.floors.map((f, i) => [String(i), f.name]),
    String(level),
  );
  const f = floor();
  for (const [id, value] of Object.entries({
    name: data.name,
    venue: data.venue,
    slug: data.id,
    levelName: f.name,
    width: f.width,
    depth: f.depth,
    theme: f.theme,
  }))
    $(id).value = value;
  const crew = data.staff.filter((s) => s.floor === f.id);
  const pairs = crew.map((s) => [s.id, s.id + ' · ' + s.location]);
  f.stands.forEach((s, i) => pairs.push(['s:' + i, '▣  ' + s.label]));
  if (!pairs.some(([key]) => key === item)) item = '';
  options($('item'), [['', t('Obyektni tanlang', 'Choose an item')], ...pairs], item);
  $('stats').textContent =
    f.width +
    ' × ' +
    f.depth +
    ' m  ·  ' +
    crew.length +
    t(' belgi', ' markers') +
    '  ·  ' +
    f.stands.length +
    t(' stend', ' stands');
  $('undo').disabled = !history.length;
  $('remove').hidden = !item;
  const svg = drawPlan($('map'), data, f, { focus: item, choose, editStand: (i) => choose('s:' + i) });
  if (item.startsWith('s:'))
    svg.querySelector('[data-stand="' + item.slice(2) + '"]').classList.add('chosen');
  svg.onclick = (e) => {
    if (!item || tab !== 'items') return;
    const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    if (pos.x >= 0 && pos.x <= f.width && pos.y >= 0 && pos.y <= f.depth)
      place(round(pos.x), round(pos.y));
  };
  renderFields();
  if (!dirty) $('json').value = text(data);
}
function field(id, label, value, apply, kind = 'text', pairs = []) {
  const container = $('objectFields');
  let input = container.querySelector('#' + id);
  if (!input) {
    const box = document.createElement('label');
    const caption = document.createElement('span');
    caption.textContent = label;
    input = document.createElement(kind === 'select' || kind === 'textarea' ? kind : 'input');
    input.id = id;
    if (kind === 'textarea') input.rows = 3;
    else if (kind !== 'select') input.type = kind;
    if (kind === 'number') input.step = 'any';
    box.append(caption, input);
    container.append(box);
  }
  if (kind === 'select') options(input, pairs, value);
  input.value = value;
  input.onchange = () => apply(kind === 'number' ? input.valueAsNumber : input.value.trim());
}
function renderFields() {
  const container = $('objectFields');
  const kind = item ? (item.startsWith('s:') ? 'stand' : 'marker') : '';
  // Keep the inputs mounted when saving an edit so the browser can finish Tab navigation.
  if (container.dataset.itemKind !== kind) {
    container.replaceChildren();
    container.dataset.itemKind = kind;
  }
  if (!kind) return;
  const o = current(),
    stand = kind === 'stand';
  const [x, y] = stand ? [o.x, o.y] : o.path[0];
  if (stand) {
    field('label', t('Stend nomi', 'Stand label'), o.label, (v) => edit(() => (o.label = v)));
    field(
      'angle',
      t('Burilish (°)', 'Angle (°)'),
      o.angle || 0,
      (v) => edit(() => (o.angle = v)),
      'number',
    );
    field(
      'standWidth',
      t('Stend eni', 'Stand width'),
      o.width,
      (v) => edit(() => (o.width = v)),
      'number',
    );
    field(
      'standDepth',
      t('Stend uzunligi', 'Stand depth'),
      o.depth,
      (v) => edit(() => (o.depth = v)),
      'number',
    );
  } else {
    field('markerID', t('Belgi kodi', 'Marker code'), o.id, (v) =>
      edit(() => {
        data.tour = data.tour.map((id) => (id === item ? v : id));
        item = o.id = v;
      }),
    );
    field('location', t('Joy nomi', 'Location'), o.location, (v) => edit(() => (o.location = v)));
    field(
      'role',
      t('Vazifa', 'Role'),
      o.role,
      (v) => edit(() => (o.role = v)),
      'select',
      data.roles.map((r) => [r.id, r.name]),
    );
    field(
      'tasks',
      t('Har qatorga bitta vazifa', 'One task per line'),
      o.tasks.join('\n'),
      (v) =>
        edit(
          () =>
            (o.tasks = v
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)),
        ),
      'textarea',
    );
    field(
      'inTour',
      t('Demo yo‘nalishi', 'Guided tour'),
      data.tour.includes(item) ? 'yes' : 'no',
      (v) =>
        edit(() => {
          data.tour = data.tour.filter((id) => id !== item);
          if (v === 'yes') data.tour.push(item);
        }),
      'select',
      [
        ['yes', t('Kiritilgan', 'Included')],
        ['no', t('Kiritilmagan', 'Excluded')],
      ],
    );
  }
  field('pointX', 'X (m)', x, (v) => place(v, y), 'number');
  field('pointY', 'Y (m)', y, (v) => place(x, v), 'number');
}
function replaceData(value) {
  edit(() => {
    data = value;
    level = 0;
    item = '';
  });
  switchTab('details');
}
async function start() {
  if (en) {
    document.documentElement.lang = 'en';
    for (const el of document.querySelectorAll('[data-en]')) el.textContent = el.dataset.en;
    $('lang').textContent = 'UZ';
    $('community').href = './join.html?lang=en';
  }
  list = await catalog();
  const template = params.get('event') || list.default;
  let draft;
  try {
    draft = sessionStorage.getItem(DRAFT_KEY);
  } catch {}
  const resume = draft && (params.get('draft') === '1' || !params.has('event'));
  data = resume ? parseEvent(draft) : await readEvent(list, template);
  options(
    $('template'),
    list.events.map((e) => [e.id, e.name]),
    list.events.some((e) => e.id === data.id) ? data.id : template,
  );
  $('lang').onclick = () => {
    if (ready() && save()) location.href = './studio.html?draft=1&lang=' + t('en', 'uz');
  };
  for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => switchTab(b.dataset.tab);
  $('floor').onchange = (e) => {
    if (!ready()) {
      $('floor').value = level;
      return;
    }
    level = Number(e.target.value);
    item = '';
    render();
  };
  $('item').onchange = (e) => choose(e.target.value);
  for (const [id, prop] of Object.entries({ name: 'name', venue: 'venue', slug: 'id' })) {
    $(id).onchange = (e) => edit(() => (data[prop] = e.target.value.trim()));
  }
  $('levelName').onchange = (e) => edit(() => (floor().name = e.target.value.trim()));
  for (const id of ['width', 'depth'])
    $(id).onchange = (e) => edit(() => (floor()[id] = e.target.valueAsNumber));
  $('theme').onchange = (e) => edit(() => (floor().theme = e.target.value));
  $('addFloor').onclick = () =>
    edit(() => {
      const f = floor();
      data.floors.push({
        id: unique('f', data.floors),
        name: t('Qavat ', 'Floor ') + (data.floors.length + 1),
        width: f.width,
        depth: f.depth,
        theme: f.theme,
        stands: [],
        objects: [],
      });
      level = data.floors.length - 1;
      item = '';
    });
  $('addStaff').onclick = () =>
    edit(() => {
      const f = floor();
      item = unique('P', data.staff);
      data.staff.push({
        id: item,
        floor: f.id,
        role: data.roles[0].id,
        location: t('Kirish', 'Entrance'),
        path: [[f.width / 2, f.depth / 2]],
        tasks: [t('Mehmonlarni kutib olish', 'Welcome guests')],
      });
      data.tour.push(item);
    });
  $('addStand').onclick = () =>
    edit(() => {
      const f = floor();
      item = 's:' + f.stands.length;
      f.stands.push({
        label: t('Yangi stend', 'New stand'),
        x: f.width / 2,
        y: f.depth / 2,
        width: 3,
        depth: 1.2,
      });
    });
  $('remove').onclick = () =>
    edit(() => {
      if (item.startsWith('s:')) floor().stands.splice(Number(item.slice(2)), 1);
      else {
        data.staff = data.staff.filter((s) => s.id !== item);
        data.tour = data.tour.filter((id) => id !== item);
      }
      item = '';
    });
  $('undo').onclick = () => {
    if (!ready() || !history.length) return;
    const before = history.pop();
    level = before.level;
    item = before.item;
    data = JSON.parse(before.value);
    save();
    render();
    message();
  };
  $('reset').onclick = async () => {
    try {
      replaceData(await readEvent(list, $('template').value));
    } catch (e) {
      message(e.message, true);
    }
  };
  $('blank').onclick = () =>
    replaceData({
      version: 1,
      id: 'new-event',
      name: t('Yangi tadbir', 'New event'),
      venue: t('Asosiy zal', 'Main hall'),
      floors: [
        {
          id: 'f1',
          name: t('1-qavat', 'Hall'),
          width: 32,
          depth: 22,
          theme: 'navy',
          stands: [],
          objects: [],
        },
      ],
      roles: [{ id: 'host', name: t('Mezbon', 'Host'), color: '#f7ba56', icon: '✦' }],
      staff: [],
      tour: [],
    });
  $('json').oninput = () => {
    dirty = true;
  };
  $('discard').onclick = () => {
    dirty = false;
    $('json').value = text(data);
    message();
  };
  $('apply').onclick = () => {
    try {
      const value = parseEvent($('json').value);
      dirty = false;
      edit(() => {
        data = value;
        level = 0;
        item = '';
      });
      message(t('JSON tekshirildi va qo‘llandi.', 'JSON validated and applied.'));
    } catch (e) {
      message(e.message, true);
    }
  };
  $('import').onclick = () => {
    if (ready()) $('file').click();
  };
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_BYTES) throw new Error('Maximum JSON size is 1 MiB');
      replaceData(parseEvent(await file.text()));
    } catch (err) {
      message(err.message, true);
    }
  };
  $('export').onclick = () => {
    if (!ready()) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text(data) + '\n'], { type: 'application/json' }));
    a.download = data.id + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  $('preview').onclick = () => {
    if (ready() && save()) location.href = './?preview=1&lang=' + t('uz', 'en');
  };
  switchTab('details');
  render();
  if (resume) message(t('Qoralama tiklandi.', 'Restored your draft.'));
}
start().catch((e) => {
  $('message').textContent = e.message;
  $('message').classList.add('error');
  const a = document.createElement('a');
  a.href = './studio.html?event=forum';
  a.textContent = t(' Namunani ochish', ' Open a template');
  a.style.color = 'inherit';
  $('message').append(a);
});
