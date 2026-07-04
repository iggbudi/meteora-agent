# Sprint 5 - Manual Test Checklist

## Navigation Tests
- [ ] Decision view loads by default
- [ ] Can switch to Edukasi view via nav link
- [ ] Can switch to About view via nav link
- [ ] Keyboard shortcuts work (1, 2, 3)
- [ ] Mobile hamburger menu works
- [ ] Hash routing works (#decision, #edu, #about)

## Decision View Tests
- [ ] Input fields visible (token, pool, dry run toggle)
- [ ] Base58 address accepted (e.g., 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU)
- [ ] Invalid address rejected (e.g., invalid!@#$%)
- [ ] Dry run toggle works
- [ ] Run button triggers analysis
- [ ] Pool quality badge appears in Scout card
- [ ] Pool score displays correctly (0-100)
- [ ] Score color coding works (green/yellow/red)

## Edukasi View Tests
- [ ] All 13 sections display
- [ ] Search filters sections correctly
- [ ] TOC navigation works
- [ ] TOC highlights active section
- [ ] Back to top button appears on scroll
- [ ] Mobile TOC collapses properly

## About View Tests
- [ ] Project info displays (name, version, type)
- [ ] Tech stack tags display
- [ ] Pipeline visualization shows
- [ ] Agent cards display (4 agents)
- [ ] Sprint status displays (8 sprints)
- [ ] Links section displays
- [ ] Mobile layout stacks vertically

## Screening Logic Tests
- [ ] Low TVL pools filtered out (< $10k)
- [ ] Low volume pools filtered out (< $1k)
- [ ] Low fee/TVL pools filtered out (< 0.01)
- [ ] High bin step pools filtered out (> 100)
- [ ] Unverified pools filtered when required
- [ ] Pool scoring calculates correctly
- [ ] Pools rank by score descending
- [ ] Top 3 pools selected by default

## Responsive Design Tests
- [ ] Mobile (375px): single column layout
- [ ] Tablet (768px): 2-column layout
- [ ] Desktop (1200px+): full layout
- [ ] Nav adapts to screen size
- [ ] Cards stack on mobile
- [ ] No horizontal scroll on mobile

## Cache & Performance Tests
- [ ] Service worker registers
- [ ] Cache version is v4
- [ ] Hard refresh loads new version
- [ ] Offline mode works (PWA)
- [ ] Page loads in < 3s
- [ ] No console errors

## Security Tests
- [ ] No XSS in pool address input
- [ ] No SQL injection possible
- [ ] Rate limiting works
- [ ] API key validation works
- [ ] Input sanitization works
- [ ] No sensitive data in logs

## Integration Tests
- [ ] Scout uses screening filters
- [ ] Analyst receives filtered data
- [ ] Narrative receives filtered data
- [ ] Dip catcher receives filtered data
- [ ] Manager aggregates correctly
- [ ] Final decision uses all signals

## Manual Test Procedure

### Setup
```bash
npm run web
# Open http://127.0.0.1:8081 in browser
```

### Test Execution
1. Open browser DevTools (F12)
2. Go to Console tab
3. Clear console
4. Follow checklist above
5. Check console for errors
6. Check Network tab for failed requests
7. Test on mobile device or resize browser

### Expected Results
- All checkboxes should be marked
- No console errors
- No network errors
- All UI elements responsive
- Pool quality badge shows score
- Screening filters work correctly

### Bug Reporting
If any test fails:
1. Note the test name
2. Describe expected vs actual behavior
3. Add screenshot if applicable
4. Check console for errors
5. Report in wiki.md under Sprint 5
