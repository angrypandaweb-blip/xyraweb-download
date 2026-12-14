// Enquiries open the visitor's email app with the details filled in.
(function () {
  const EMAIL = 'support@anodeh.com';
  const link = document.getElementById('mailLink');
  link.textContent = EMAIL;
  link.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Advertising on Xyra');
  const pkg = document.getElementById('fPkg');
  document.querySelectorAll('.enq').forEach(function (a) {
    a.addEventListener('click', function () { pkg.value = a.dataset.pkg; });
  });
  document.getElementById('enqForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const biz = document.getElementById('fBiz').value.trim();
    const body = 'Package: ' + pkg.value + '\nBusiness: ' + biz +
      '\nName and phone: ' + document.getElementById('fName').value.trim() +
      '\n\n' + document.getElementById('fMsg').value.trim();
    location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Advertising on Xyra: ' + pkg.value + ' (' + biz + ')') +
      '&body=' + encodeURIComponent(body);
  });
})();
