import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

test.describe('系统管理与数据库页面', () => {
  test('服务器信息页展示概览、会话、缓存与进程程序集', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/Index/Main');
    await expect(page.getByText('系统概览', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.arco-descriptions').first()).toContainText('运行时版本');
    await expect(page.locator('.arco-tabs-tab').filter({ hasText: '服务器变量' })).toBeVisible();

    await page.locator('.arco-tabs-tab').filter({ hasText: /^会话$/ }).click();
    await expect(page.getByText(/会话数量：\d+/)).toBeVisible();

    await page.locator('.arco-tabs-tab').filter({ hasText: /^缓存$/ }).click();
    await expect(page.getByText('缓存数量', { exact: true })).toBeVisible();

    await page.locator('.arco-tabs-tab').filter({ hasText: /^进程模块$/ }).click();
    await expect(page.locator('.arco-tabs-pane:visible .arco-table-element tbody tr').first()).toBeVisible({
      timeout: 20_000,
    });

    await page.locator('.arco-tabs-tab').filter({ hasText: /^程序集$/ }).click();
    await expect(page.locator('.arco-tabs-pane:visible .arco-table-element tbody tr').first()).toBeVisible({
      timeout: 20_000,
    });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('数据库管理：连接详情、结构/差异查看、表结构下载与备份下载', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/Db');
    await expect(page.getByText('数据库连接', { exact: true })).toBeVisible({ timeout: 20_000 });
    const firstRow = page.locator('.arco-table-element tbody tr').first();
    await expect(firstRow).toBeVisible({ timeout: 20_000 });

    // 连接信息详情：显示已脱敏的完整连接串
    await firstRow.getByText('查看', { exact: true }).click();
    const connModal = page.locator('.arco-modal:visible').filter({ hasText: '连接信息' });
    await expect(connModal).toBeVisible();
    await expect(connModal).toContainText('连接串');
    await expect(connModal).toContainText('脱敏');
    await connModal.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(connModal).toBeHidden();

    // 实体数量可点击打开实体结构
    await firstRow.locator('a').filter({ hasText: /^\d+$/ }).first().click();
    const schemaModal = page.locator('.arco-modal:visible').filter({ hasText: '实体结构' });
    await expect(schemaModal).toBeVisible();
    await expect(schemaModal.locator('.arco-collapse-item').first()).toBeVisible({ timeout: 20_000 });
    await schemaModal.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(schemaModal).toBeHidden();

    // 模型差异
    await firstRow.getByRole('button', { name: '查看差异', exact: true }).click();
    const diffModal = page.locator('.arco-modal:visible').filter({ hasText: '模型差异' });
    await expect(diffModal).toBeVisible();
    await expect.poll(async () => diffModal.locator('.arco-spin-loading').count()).toBe(0);
    await diffModal.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(diffModal).toBeHidden();

    // 下载表结构是 XML，不再误存为 zip 备份
    const xmlDownloadPromise = page.waitForEvent('download', { timeout: 20_000 });
    await firstRow.getByRole('button', { name: '下载表结构', exact: true }).click();
    const xmlDownload = await xmlDownloadPromise;
    expect(xmlDownload.suggestedFilename()).toMatch(/\.xml$/i);
    const xml = fs.readFileSync(await xmlDownload.path(), 'utf8');
    expect(xml.trimStart().startsWith('<')).toBe(true);

    // 备份并下载直接返回 zip 文件流，且需要确认
    const zipDownloadPromise = page.waitForEvent('download', { timeout: 30_000 });
    await firstRow.getByRole('button', { name: '备份并下载', exact: true }).click();
    const confirm = page.locator('.arco-modal:visible').filter({ hasText: '备份并下载' }).last();
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: '确定', exact: true }).click();
    const zipDownload = await zipDownloadPromise;
    expect(zipDownload.suggestedFilename()).toMatch(/\.zip$/i);
    const zipHeader = fs.readFileSync(await zipDownload.path()).subarray(0, 2).toString('latin1');
    expect(zipHeader).toBe('PK');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
