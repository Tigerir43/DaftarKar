/* Pingto admin panel — vanilla JS, no dependencies. */
(function () {
	'use strict';

	var doc = document;
	var token = (doc.querySelector('meta[name="csrf-token"]') || {}).content || '';
	var uploadUrl = (doc.querySelector('meta[name="upload-url"]') || {}).content || '';

	/* Confirm destructive actions ---------------------------------------- */
	doc.addEventListener('submit', function (e) {
		var msg = e.target.getAttribute('data-confirm');
		if (msg && !window.confirm(msg)) {
			e.preventDefault();
		}
	});

	/* Unsaved changes guard ------------------------------------------------ */
	doc.querySelectorAll('[data-dirty-guard]').forEach(function (form) {
		var dirty = false;
		form.addEventListener('input', function () { dirty = true; });
		form.addEventListener('change', function () { dirty = true; });
		form.addEventListener('submit', function () { dirty = false; });
		window.addEventListener('beforeunload', function (e) {
			if (dirty) {
				e.preventDefault();
				e.returnValue = '';
			}
		});
	});

	/* Color fields: show hex ----------------------------------------------- */
	doc.querySelectorAll('.ad-color input').forEach(function (input) {
		input.addEventListener('input', function () {
			input.nextElementSibling.textContent = input.value;
		});
	});

	/* Image preview -------------------------------------------------------- */
	doc.querySelectorAll('[data-image-input]').forEach(function (input) {
		input.addEventListener('change', function () {
			var box = input.closest('.ad-image').querySelector('.ad-image__preview');
			if (input.files && input.files[0] && /^image\//.test(input.files[0].type)) {
				var img = doc.createElement('img');
				img.alt = '';
				img.src = URL.createObjectURL(input.files[0]);
				box.textContent = '';
				box.appendChild(img);
			}
		});
	});

	/* Slug auto-fill ------------------------------------------------------- */
	function slugify(s) {
		return s.toLowerCase().trim()
			.replace(/[‌_]/g, '-')
			.replace(/[^\p{L}\p{N}\s-]+/gu, '')
			.replace(/[\s-]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 120);
	}
	doc.querySelectorAll('[data-slug]').forEach(function (slug) {
		var src = slug.form && slug.form.elements[slug.getAttribute('data-slug')];
		if (!src) { return; }
		var touched = slug.value !== '';
		slug.addEventListener('input', function () { touched = slug.value !== ''; });
		src.addEventListener('input', function () {
			if (!touched) { slug.value = slugify(src.value); }
		});
	});

	/* Character counters --------------------------------------------------- */
	doc.querySelectorAll('[data-counter]').forEach(function (input) {
		var limit = parseInt(input.getAttribute('data-counter'), 10);
		var out = doc.createElement('span');
		out.className = 'ad-counter';
		input.insertAdjacentElement('afterend', out);
		function upd() {
			out.textContent = input.value.length + ' / ' + limit;
			out.classList.toggle('is-over', input.value.length > limit);
		}
		input.addEventListener('input', upd);
		upd();
	});

	/* Repeaters ------------------------------------------------------------ */
	doc.querySelectorAll('[data-repeater]').forEach(function (rep) {
		var rows = rep.querySelector('[data-rows]');
		var tpl = rep.querySelector('template[data-template]');
		var counter = Date.now();

		function bindRow(row) {
			var title = row.querySelector('[data-row-title]');
			var src = row.querySelector('[data-title-source]');
			if (src && title) {
				var upd = function () {
					var v = src.tagName === 'SELECT' ? src.options[src.selectedIndex].text : src.value;
					title.textContent = v || 'مورد جدید';
				};
				src.addEventListener('input', upd);
				src.addEventListener('change', upd);
			}
		}

		rows.querySelectorAll('[data-row]').forEach(function (row) {
			if (rows.children.length > 3) { row.classList.add('is-collapsed'); }
			bindRow(row);
		});

		rep.addEventListener('click', function (e) {
			var btn = e.target.closest('button');
			var row = e.target.closest('[data-row]');
			if (btn && btn.hasAttribute('data-add')) {
				var html = tpl.innerHTML.replace(/__i__/g, 'n' + (counter++));
				var wrap = doc.createElement('ol');
				wrap.innerHTML = html;
				var fresh = wrap.firstElementChild;
				rows.appendChild(fresh);
				bindRow(fresh);
				var first = fresh.querySelector('input:not([type=hidden]), textarea, select');
				if (first) { first.focus(); }
				rep.closest('form').dispatchEvent(new Event('change'));
				return;
			}
			if (!row) { return; }
			if (btn && btn.hasAttribute('data-remove')) {
				if (window.confirm('این مورد حذف شود؟')) { row.remove(); }
			} else if (btn && btn.hasAttribute('data-up') && row.previousElementSibling) {
				rows.insertBefore(row, row.previousElementSibling);
			} else if (btn && btn.hasAttribute('data-down') && row.nextElementSibling) {
				rows.insertBefore(row.nextElementSibling, row);
			} else if (!btn && e.target.closest('.ad-row__head')) {
				row.classList.toggle('is-collapsed');
			}
		});
	});

	/* Sortable tables (move up / down, then save) ------------------------- */
	doc.querySelectorAll('[data-sortable]').forEach(function (tbody) {
		var save = doc.querySelector('[data-sort-save]');
		tbody.addEventListener('click', function (e) {
			var btn = e.target.closest('[data-move]');
			if (!btn) { return; }
			var tr = btn.closest('tr');
			if (btn.getAttribute('data-move') === 'up' && tr.previousElementSibling) {
				tbody.insertBefore(tr, tr.previousElementSibling);
			} else if (btn.getAttribute('data-move') === 'down' && tr.nextElementSibling) {
				tbody.insertBefore(tr.nextElementSibling, tr);
			}
			if (save) { save.disabled = false; }
		});
	});

	/* Minimal rich-text (HTML) editor ------------------------------------ */
	function wrapSel(ta, before, after, placeholder) {
		var s = ta.selectionStart, en = ta.selectionEnd;
		var sel = ta.value.slice(s, en) || placeholder || '';
		ta.setRangeText(before + sel + after, s, en, 'end');
		ta.focus();
		ta.dispatchEvent(new Event('input', { bubbles: true }));
	}

	function uploadImage(ta) {
		var input = doc.createElement('input');
		input.type = 'file';
		input.accept = 'image/png,image/jpeg,image/webp,image/gif';
		input.addEventListener('change', function () {
			if (!input.files || !input.files[0]) { return; }
			var fd = new FormData();
			fd.append('file', input.files[0]);
			fd.append('_token', token);
			fetch(uploadUrl, {
				method: 'POST', body: fd, credentials: 'same-origin'
			}).then(function (r) { return r.json(); }).then(function (res) {
				if (res.ok) {
					var alt = window.prompt('متن جایگزین تصویر (alt):', '') || '';
					wrapSel(ta, '<img src="' + res.url + '" alt="' + alt.replace(/["<>&]/g, '') + '" loading="lazy">', '', '');
				} else {
					window.alert(res.error || 'خطا در بارگذاری تصویر');
				}
			}).catch(function () { window.alert('خطا در بارگذاری تصویر'); });
		});
		input.click();
	}

	doc.querySelectorAll('[data-rte]').forEach(function (rte) {
		var ta = rte.querySelector('textarea');
		var preview = rte.querySelector('.ad-rte__preview');
		rte.querySelector('.ad-rte__bar').addEventListener('click', function (e) {
			var btn = e.target.closest('[data-cmd]');
			if (!btn) { return; }
			var cmd = btn.getAttribute('data-cmd');
			switch (cmd) {
				case 'ul':
				case 'ol':
					var lines = (ta.value.slice(ta.selectionStart, ta.selectionEnd) || 'مورد').split(/\n/);
					ta.setRangeText('<' + cmd + '>\n' + lines.map(function (l) { return '  <li>' + l + '</li>'; }).join('\n') + '\n</' + cmd + '>', ta.selectionStart, ta.selectionEnd, 'end');
					ta.focus();
					ta.dispatchEvent(new Event('input', { bubbles: true }));
					break;
				case 'a':
					var href = window.prompt('آدرس لینک (https://...)', 'https://');
					if (href && /^(https?:\/\/|\/|#|mailto:)/i.test(href)) {
						wrapSel(ta, '<a href="' + href.replace(/"/g, '%22') + '">', '</a>', 'متن لینک');
					}
					break;
				case 'img':
					uploadImage(ta);
					break;
				case 'preview':
					var show = preview.hidden;
					preview.hidden = !show;
					ta.hidden = show;
					btn.classList.toggle('is-active', show);
					if (show) {
						// Preview is rendered in an inert template-parsed fragment (scripts never run).
						var t = doc.createElement('template');
						t.innerHTML = ta.value;
						t.content.querySelectorAll('script,iframe,object,embed,style').forEach(function (n) { n.remove(); });
						t.content.querySelectorAll('*').forEach(function (n) {
							Array.prototype.slice.call(n.attributes).forEach(function (a) {
								if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) { n.removeAttribute(a.name); }
							});
						});
						preview.textContent = '';
						preview.appendChild(t.content);
					}
					break;
				default:
					wrapSel(ta, '<' + cmd + '>', '</' + cmd + '>', '');
			}
		});
	});
}());
