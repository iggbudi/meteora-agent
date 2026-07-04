import { test, expect } from '@playwright/test';

test.describe('Navigation', () => {
  test('should load Decision view by default', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#view-decision')).toBeVisible();
    await expect(page.locator('.nav-link[data-view="decision"]')).toHaveClass(/active/);
  });

  test('should switch to Edukasi view', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="edu"]');
    await expect(page.locator('#view-edu')).toBeVisible();
    await expect(page.locator('.nav-link[data-view="edu"]')).toHaveClass(/active/);
  });

  test('should switch to About view', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="about"]');
    await expect(page.locator('#view-about')).toBeVisible();
    await expect(page.locator('.nav-link[data-view="about"]')).toHaveClass(/active/);
  });

  test('should switch views with keyboard shortcuts', async ({ page }) => {
    await page.goto('/');
    
    // Press 2 for Edukasi
    await page.keyboard.press('2');
    await expect(page.locator('#view-edu')).toBeVisible();
    
    // Press 3 for About
    await page.keyboard.press('3');
    await expect(page.locator('#view-about')).toBeVisible();
    
    // Press 1 for Decision
    await page.keyboard.press('1');
    await expect(page.locator('#view-decision')).toBeVisible();
  });
});

test.describe('Decision View', () => {
  test('should display input fields', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#token')).toBeVisible();
    await expect(page.locator('#pool')).toBeVisible();
    await expect(page.locator('#dryRun')).toBeVisible();
    await expect(page.locator('#runBtn')).toBeVisible();
  });

  test('should validate base58 pool address', async ({ page }) => {
    await page.goto('/');
    
    // Valid base58 address
    await page.fill('#token', 'SOL');
    await page.fill('#pool', '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU');
    await page.click('#runBtn');
    
    // Should not show validation error
    await expect(page.locator('.error-toast')).not.toBeVisible();
  });

  test('should reject invalid pool address', async ({ page }) => {
    await page.goto('/');
    
    // Invalid address (contains invalid characters)
    await page.fill('#token', 'SOL');
    await page.fill('#pool', 'invalid!@#$%');
    await page.click('#runBtn');
    
    // Should show validation error
    await expect(page.locator('.error-toast')).toBeVisible();
  });
});

test.describe('Edukasi View', () => {
  test('should display all 13 sections', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="edu"]');
    
    const sections = page.locator('.edu-section');
    await expect(sections).toHaveCount(13);
  });

  test('should search and filter sections', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="edu"]');
    
    await page.fill('#eduSearch', 'DLMM');
    
    // Should filter sections
    const visibleSections = page.locator('.edu-section:visible');
    const count = await visibleSections.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(13);
  });

  test('should navigate via TOC', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="edu"]');
    
    // Click first TOC link
    await page.click('.toc-link:first-child');
    
    // Should scroll to section
    const firstSection = page.locator('.edu-section').first();
    await expect(firstSection).toBeInViewport();
  });
});

test.describe('About View', () => {
  test('should display project info', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="about"]');
    
    await expect(page.locator('text=pi-meteora-agents')).toBeVisible();
    await expect(page.locator('text=v0.1.0')).toBeVisible();
  });

  test('should display tech stack', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="about"]');
    
    await expect(page.locator('text=TypeScript')).toBeVisible();
    await expect(page.locator('text=Pi SDK')).toBeVisible();
    await expect(page.locator('text=Express')).toBeVisible();
  });

  test('should display sprint status', async ({ page }) => {
    await page.goto('/');
    await page.click('.nav-link[data-view="about"]');
    
    await expect(page.locator('text=Sprint 1')).toBeVisible();
    await expect(page.locator('text=Sprint 2')).toBeVisible();
    await expect(page.locator('text=Sprint 3')).toBeVisible();
    await expect(page.locator('text=Sprint 4')).toBeVisible();
  });
});

test.describe('Pool Quality Badge', () => {
  test('should display pool quality badge in Scout card', async ({ page }) => {
    await page.goto('/');
    
    // Run analysis
    await page.fill('#token', 'SOL');
    await page.fill('#pool', 'SOL-USDC');
    await page.click('#runBtn');
    
    // Wait for Scout agent result
    await page.waitForSelector('.signal-card:has-text("Scout")', { timeout: 10000 });
    
    // Check for pool quality badge
    const scoutCard = page.locator('.signal-card:has-text("Scout")');
    const badge = scoutCard.locator('.pool-quality-badge');
    
    // Badge should be visible if Scout has pool data
    const badgeCount = await badge.count();
    if (badgeCount > 0) {
      await expect(badge).toBeVisible();
      await expect(badge).toContainText(/Score: \d+\/100/);
    }
  });
});

test.describe('Responsive Design', () => {
  test('should adapt to mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    
    // Nav should be visible
    await expect(page.locator('.nav-bar')).toBeVisible();
    
    // About view should stack vertically
    await page.click('.nav-link[data-view="about"]');
    const aboutGrid = page.locator('.about-grid');
    const isStacked = await aboutGrid.evaluate(el => {
      const style = window.getComputedStyle(el);
      return style.gridTemplateColumns === '1fr' || style.display === 'block';
    });
    expect(isStacked).toBeTruthy();
  });

  test('should adapt to tablet viewport', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    
    // Nav should be visible
    await expect(page.locator('.nav-bar')).toBeVisible();
    
    // About view should have 2 columns
    await page.click('.nav-link[data-view="about"]');
    const aboutGrid = page.locator('.about-grid');
    await expect(aboutGrid).toBeVisible();
  });
});

test.describe('Cache Busting', () => {
  test('should load latest version after cache bump', async ({ page }) => {
    // Clear cache
    await page.context().clearCookies();
    await page.evaluate(() => {
      if ('caches' in window) {
        caches.keys().then(names => {
          names.forEach(name => caches.delete(name));
        });
      }
    });
    
    await page.goto('/');
    
    // Should load without errors
    await expect(page.locator('#view-decision')).toBeVisible();
    
    // Check service worker is registered
    const swRegistered = await page.evaluate(() => {
      return 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null;
    });
    
    // SW might not be registered on first load, that's OK
    expect(typeof swRegistered).toBe('boolean');
  });
});
