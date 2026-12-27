// Picks one of the two looks before anything is drawn: style.css or style2.css.
// ?look=2 in the address opens the second one; the choice is kept in this browser.
(function () {
  let look = 1;
  try { look = JSON.parse(localStorage.getItem('nuudel.look')) === 2 ? 2 : 1; } catch { /* no storage here */ }
  const asked = new URLSearchParams(location.search).get('look');
  if (asked === '1' || asked === '2') look = Number(asked);
  document.documentElement.dataset.look = look;
  if (look === 2) document.getElementById('skin').href = 'style2.css';
})();
