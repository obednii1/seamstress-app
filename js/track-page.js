import { loadTracking, trackingHtml } from './track.js';

const app = document.getElementById('app');
const token = new URLSearchParams(location.search).get('t') || '';

(async function () {
  try {
    const d = await loadTracking(token);
    app.innerHTML = trackingHtml(d);
    document.title = d ? d.shop_name + ' · Your order' : 'Order not found';
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="pad center"><p>We could not load your order. Please check your internet connection and try again.</p>' +
      '<button type="button" class="btn" onclick="location.reload()">Try again</button></div>';
  }
})();
