(function () {
    var theme = localStorage.getItem('ui-theme') || 'dark';
    if (theme === 'system') {
        theme = window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark' : 'light';
    }
    var root = document.documentElement;
    root.classList.add(theme);
    root.dataset.theme = localStorage.getItem('ui-palette') || 'pitjob';
})();
