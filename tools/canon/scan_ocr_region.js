const image = document.getElementById('original');
const marker = document.getElementById('region');
const status = document.getElementById('region-status');
const form = document.querySelector('select[name="box"]').form;
const {box, custom, absent} = form.elements;

function showRegion() {
  marker.hidden = true;
  const raw = custom.value.trim() || box.value;
  if (!raw || absent.checked) {
    status.textContent = raw && absent.checked ? '检查全页缺词前请清除选区。' : '';
    return;
  }
  const parts = raw.split(',').map(part => part.trim());
  const [x, y, width, height] = parts.map(Number);
  if (!image.naturalWidth) return;
  if (parts.length !== 4 || !parts.every(part => /^\d+$/.test(part)) ||
      width <= 0 || height <= 0 || x + width > image.naturalWidth || y + height > image.naturalHeight) {
    status.textContent = '选区超出原图或坐标格式有误。';
    return;
  }
  marker.style.left = 100 * x / image.naturalWidth + '%';
  marker.style.top = 100 * y / image.naturalHeight + '%';
  marker.style.width = 100 * width / image.naturalWidth + '%';
  marker.style.height = 100 * height / image.naturalHeight + '%';
  marker.hidden = false;
  status.textContent = '原图选区（像素） · ' + [x, y, width, height].join(', ');
}

box.addEventListener('change', showRegion);
custom.addEventListener('input', showRegion);
absent.addEventListener('change', showRegion);
image.addEventListener('load', showRegion);
for (const button of document.querySelectorAll('[data-box]')) {
  button.addEventListener('click', () => {
    box.value = button.dataset.box;
    custom.value = '';
    absent.checked = false;
    showRegion();
    image.scrollIntoView({block: 'nearest'});
  });
}
showRegion();
