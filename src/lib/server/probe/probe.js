/* Second file of the example page: shows that content can load its own files. */
/* global report */
report(true, 'Eigene Dateien werden geladen');
fetch('https://example.com/')
	.then(() => report(false, 'Verbindungen nach außen sind gesperrt'))
	.catch(() => report(true, 'Verbindungen nach außen sind gesperrt'))
	.finally(() => (document.body.dataset.done = 'true'));
