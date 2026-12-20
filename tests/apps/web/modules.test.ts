import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { modules } from '@health/contracts';
import { modulePages } from '../../../apps/web/src/modules/index';

test('all module pages render their heading and expected content', () => {
  for (const module of modules) {
    const markup = renderToStaticMarkup(createElement(modulePages[module.id]));
    if (module.id === 'knowledge') {
      assert.ok(markup.includes('Kiến thức sức khỏe'));
      assert.ok(markup.includes('Tìm kiếm kiến thức sức khỏe'));
    } else if (module.id === 'accounts') {
      assert.ok(markup.includes('Tài khoản cá nhân'));
      assert.ok(markup.includes('Thông tin cá nhân'));
      assert.ok(markup.includes('Đổi mật khẩu'));
      assert.ok(markup.includes('Xóa tài khoản'));
    } else if (module.id === 'chat') {
      assert.ok(markup.includes('Trò chuyện'));
      assert.ok(markup.includes('Trợ lý Sức khỏe AI'));
    } else {
      const normalized = markup.replaceAll('&amp;', '&');
      assert.ok(normalized.includes(module.title), `${module.id}: title`);
      assert.ok(normalized.includes(module.description), `${module.id}: description`);
      assert.ok(!normalized.includes(`MODULE ${String(module.number).padStart(2, '0')}`));
      for (const uc of module.useCases) {
        assert.ok(!normalized.includes(uc), `${module.id}: should not expose ${uc}`);
      }
    }
    assert.ok(markup.includes(`heading-${module.id}`));
  }
});
