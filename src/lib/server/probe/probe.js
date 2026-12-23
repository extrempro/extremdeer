/* Second file of the example page: shows that content can load its own files. */
/* global report */
report(true, 'Eigene Dateien werden geladen');

const request = fetch('https://example.com/').then(
	() => report(false, 'Anfragen nach außen sind gesperrt'),
	() => report(true, 'Anfragen nach außen sind gesperrt')
);

/* A network candidate means the browser would open direct connections. */
const direct = new Promise((resolve) => {
	const wait = setTimeout(() => resolve(true), 1500);
	try {
		const connection = new RTCPeerConnection();
		connection.onicecandidate = (event) => {
			if (!event.candidate) return;
			clearTimeout(wait);
			resolve(false);
		};
		connection.createDataChannel('probe');
		connection.createOffer().then((offer) => connection.setLocalDescription(offer));
	} catch {
		clearTimeout(wait);
		resolve(true);
	}
}).then((good) =>
	report(
		good,
		'Direktverbindungen (WebRTC) sind gesperrt' + (good ? '' : ', nicht in diesem Browser')
	)
);

Promise.all([request, direct]).then(() => (document.body.dataset.done = 'true'));
