/**
 * Code.gs — ponto de entrada do Web App.
 * doGet() roda quando alguém abre a URL e devolve a página montada.
 */

function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Finance Tracker')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** Usado no Index.html: <?!= include('Styles') ?> */
function include(nome) {
  return HtmlService.createHtmlOutputFromFile(nome).getContent();
}
