export interface DemoFixture {
  url: string;
  label: string;
  html: string;
}

export const DEMO_FIXTURES: DemoFixture[] = [
  {
    url: 'demo://miaw-vice-versa-2',
    label: 'Film · Vice-versa 2 (2024)',
    html: `<!doctype html>
<html>
  <head>
    <title>Regarder gratuitement Vice-versa 2 (2024) en streaming VF · MIAW</title>
    <meta property="og:title" content="Vice-versa 2 (2024) · MIAW" />
  </head>
  <body>
    <script>self.__next_f.push([1,"{\"target\":{\"kind\":\"movie\",\"tmdbId\":1022789},\"title\":\"Vice-versa 2\"}"])</script>
    <script>self.__next_f.push([1,"[\"$\",\"title\",\"0\",{\"children\":\"Vice-versa 2 (2024) · MIAW\"}]"])</script>
    <h1>Regarder Vice-versa 2 en streaming sur miaou tv</h1>
    <iframe src="https://embedwave.cc/e/vice-versa-2-vf" title="Lecteur 1 · VF · embedwave.cc"></iframe>
    <iframe src="https://sharecloudy.com/iframe/vice-versa-2-vostfr" title="Lecteur 2 · VOSTFR · sharecloudy.com"></iframe>
    <iframe src="/api/blink/play?token=ephemeral"></iframe>
  </body>
</html>`,
  },
  {
    url: 'demo://miaw-harry-potter',
    label: "Film · Harry Potter à l'école des sorciers (2001)",
    html: `<!doctype html>
<html>
  <head>
    <title>Harry Potter à l&#x27;école des sorciers (2001) · MIAW</title>
  </head>
  <body>
    <script>self.__next_f.push([1,"{\"target\":{\"kind\":\"movie\",\"tmdbId\":671},\"title\":\"Harry Potter à l&#x27;école des sorciers\"}"])</script>
    <script>self.__next_f.push([1,"[\"$\",\"title\",\"0\",{\"children\":\"Harry Potter à l&#x27;école des sorciers (2001) · MIAW\"}]"])</script>
    <h1>Harry Potter à l&#x27;école des sorciers</h1>
    <iframe src="https://uqload.vc/embed-hp1-vf.html" title="Lecteur 1 · VF · uqload.vc"></iframe>
    <iframe src="https://vidcore.org/embed-hp1-vo" title="Lecteur 2 · VO · vidcore.org"></iframe>
    <iframe src="https://miaw.tv/api/miwav/token-ephemere"></iframe>
  </body>
</html>`,
  },
  {
    url: 'demo://miaw-chihiro',
    label: 'Animation · Le Voyage de Chihiro (2001)',
    html: `<!doctype html>
<html>
  <head>
    <title>Le Voyage de Chihiro (2001) · MIAW</title>
  </head>
  <body>
    <script>self.__next_f.push([1,"{\"target\":{\"kind\":\"movie\",\"tmdbId\":129},\"title\":\"Le Voyage de Chihiro\"}"])</script>
    <script>self.__next_f.push([1,"[\"$\",\"title\",\"0\",{\"children\":\"Le Voyage de Chihiro (2001) · MIAW\"}]"])</script>
    <h1>Le Voyage de Chihiro (2001)</h1>
    <iframe src="https://sharecloudy.com/iframe/chihiro-vf" title="Lecteur 1 · VF · sharecloudy.com"></iframe>
    <iframe src="https://vidzy.org/embed-chihiro-vostfr.html" title="Lecteur 2 · VOSTFR · vidzy.org"></iframe>
  </body>
</html>`,
  },
];

export function getDemoHtmlByUrl(url: string): string | null {
  const found = DEMO_FIXTURES.find((f) => f.url === url.trim());
  return found ? found.html : null;
}
