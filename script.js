const $ = (selector) => document.querySelector(selector);

const bag = $('#bag');
const screen_ = $('#screen');
const report = $('#report');
const readout = $('#readout');
const target = $('#target');
const items = [...document.querySelectorAll('.item')];
const filters = [...document.querySelectorAll('[data-filter]')];
const introduction = report.innerHTML;

const inspected = new Set();
let selected = null;

const checks = new Map(items.map((item, index) => {
  const row = document.createElement('li');
  row.innerHTML = `<button class="check" aria-pressed="false">
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1" y="1" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"/>
      <path class="tick" d="M4 8l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2"/>
    </svg><span></span></button>`;
  const check = row.firstElementChild;
  check.dataset.blank = `Item ${index + 1}`;
  check.addEventListener('click', () => select(item));
  $('#checklist').append(row);
  return [item, check];
}));

const paperworkFor = (item) => $(`#plain-${item.dataset.item}`);

function updateChecklist() {
  checks.forEach((check, item) => {
    const done = inspected.has(item.dataset.item);
    check.classList.toggle('is-done', done);
    check.setAttribute('aria-pressed', item === selected);
    check.querySelector('span').textContent = done ? paperworkFor(item).dataset.name : check.dataset.blank;
  });
}

/* ---------- Threat box ---------- */

function drawTarget(item, preview) {
  if (!item) {
    target.setAttribute('hidden', '');
    return;
  }
  // Measure the clickable areas: they fit the objects more tightly than the drawings do
  const boxes = [...item.querySelectorAll('.hit')].map((hit) => hit.getBBox());
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));

  $('#target-path').setAttribute('d', `M${x} ${y}H${right}V${bottom}H${x}Z`);
  target.classList.toggle('is-preview', preview);
  target.removeAttribute('hidden');

  const text = $('#target-label text');
  text.textContent = paperworkFor(item).dataset.name;
  $('#target-label rect').setAttribute('width', text.getBBox().width + 18);
  $('#target-label').setAttribute('transform', `translate(${x - 2} ${y - 28})`);
}

/* ---------- Reports ---------- */

function print(...content) {
  report.replaceChildren(...content);
  report.classList.remove('is-new');
  void report.offsetWidth; // restart the printing animation
  report.classList.add('is-new');
  // On phones the buttons sit below the report, so bring its start back into view
  const { top } = report.getBoundingClientRect();
  if (top < 0 || top > innerHeight * 0.7) report.scrollIntoView({ block: 'start' });
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function select(item) {
  selected = item;
  inspected.add(item.dataset.item);
  items.forEach((other) => other.setAttribute('aria-pressed', other === item));
  drawTarget(item, false);
  updateChecklist();

  const paperwork = paperworkFor(item);
  const content = [...paperwork.children].map((child) => child.cloneNode(true));
  content.forEach((node) => node.querySelectorAll('.more').forEach((more) => more.remove()));
  if (paperwork.querySelector('.more')) {
    const rest = element('a', 'Read the full version');
    rest.href = `#${paperwork.id}`;
    const line = element('p', '');
    line.append(rest);
    content.push(line);
  }
  if ('prohibited' in paperwork.dataset) content.push(element('p', 'Not allowed on board', 'stamp'));
  print(...content);

  readout.textContent = inspected.size === items.length
    ? `All ${items.length} items inspected`
    : `${inspected.size} of ${items.length} items inspected`;
}

function deselect() {
  selected = null;
  items.forEach((item) => item.setAttribute('aria-pressed', false));
  drawTarget(null);
  updateChecklist();
}

/* ---------- Items ---------- */

items.forEach((item) => {
  item.setAttribute('role', 'button');
  item.setAttribute('tabindex', '0');
  item.setAttribute('aria-pressed', 'false');
  item.setAttribute('aria-label', paperworkFor(item).dataset.name);

  item.addEventListener('click', () => select(item));
  item.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    select(item);
  });

  const preview = () => { if (item !== selected) drawTarget(item, true); };
  const restore = () => drawTarget(selected, false);
  item.addEventListener('pointerenter', preview);
  item.addEventListener('pointerleave', restore);
  item.addEventListener('focus', preview);
  item.addEventListener('blur', restore);
});

/* ---------- Console ---------- */

function filterBy(kind) {
  filters.forEach((key) => key.setAttribute('aria-pressed', key.dataset.filter === kind));
  bag.classList.toggle('is-filtered', kind !== 'all');
  items.forEach((item) => item.classList.toggle('is-match', item.dataset.kind === kind));
}

filters.forEach((key) => key.addEventListener('click', () => filterBy(key.dataset.filter)));

function switchView() {
  const negative = screen_.classList.toggle('is-negative');
  $('#view-name').textContent = negative ? 'Normal view' : 'Negative view';
}

$('#view').addEventListener('click', () => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm || !document.startViewTransition) switchView();
  // "ready" fails if the sweep gets skipped, for example by a second click. The view still changes.
  else document.startViewTransition(switchView).ready.catch(() => {});
});

$('#hold').addEventListener('click', () => {
  filterBy('all');
  select($('.item[data-item="phone"]'));
});

/* ---------- Conveyor ---------- */

const needsBag = [$('#hold'), $('#through'), ...filters, ...checks.values()];

function bagArrives() {
  bag.classList.remove('is-out', 'is-in');
  void bag.getBoundingClientRect(); // jump back to the start of the belt first
  bag.classList.add('is-in');
  items.forEach((item) => item.setAttribute('tabindex', '0'));
  needsBag.forEach((key) => { key.disabled = false; });
  updateChecklist();
  readout.textContent = `${items.length} items detected`;
}

$('#through').addEventListener('click', () => {
  const missed = items.length - inspected.size;
  const smuggled = items
    .filter((item) => 'prohibited' in paperworkFor(item).dataset && !inspected.has(item.dataset.item))
    .map((item) => paperworkFor(item).dataset.prohibited);
  deselect();
  filterBy('all');
  bag.classList.replace('is-in', 'is-out');
  items.forEach((item) => item.setAttribute('tabindex', '-1'));
  needsBag.forEach((key) => { key.disabled = true; });
  readout.textContent = 'Belt clear';

  const verdict = missed === 0
    ? 'You checked everything in it.'
    : `You let it through with ${missed} ${missed === 1 ? 'item' : 'items'} unchecked.`;
  const again = element('button', 'Scan it again', 'key');
  again.addEventListener('click', () => {
    inspected.clear();
    report.innerHTML = introduction;
    bagArrives();
    items[0].focus({ preventScroll: true });
  });

  print(
    element('h2', 'Bag cleared.'),
    element('p', verdict),
    ...(smuggled.length ? [element('p', `There was ${smuggled.join(' and ')} in there.`)] : []),
    again,
  );
  again.focus({ preventScroll: true });
});

bagArrives();
