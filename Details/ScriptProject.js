const Nav = document.getElementById('Section-nav-projets')

const Overview = document.getElementById('Overview');
const Context = document.getElementById('Context');
const Annalyse = document.getElementById('Annalyse');

const GameName = document.getElementById('GameName')

const URLParam = new URLSearchParams(window.location.search)
const ID = URLParam.get('id');

fetch(`https://gist.githubusercontent.com/Foste380/720adaabc2d1754840039bd6059abdfc/raw/${ID}.json`)
    .then(response => response.json())
    .then(data => {
        const Name = data.Nom;
        GameName.innerHTML = Name;

        const MainColor = data.Color;
        document.documentElement.style.setProperty('--Identity', MainColor);

        var NewNav = "";
        if (data.PreSelection) {
            NewNav += `<a href="Project.html?id=${data.PreSelection.Id}" class="flex-container" style="margin-right: 0.5rem;">
                            <img class="flèche" src="../Image/State/flèche de gauche.png">
                            ${data.PreSelection.Nom}
                        </a>`
        }
        if (data.PostSelection) {
            NewNav += `<a href="Project.html?id=${data.PostSelection.Id}" class="flex-container"">
                            ${data.PostSelection.Nom}
                            <img class="flèche" src="../Image/State/flèche de droite.png">
                        </a>`
        }
        if (NewNav != "") {
            Nav.innerHTML += NewNav;
        }

        const OverData = data.Section[0].Content;
        const NewOver = `<div>
                            <video src="${OverData.Trailer}"
                                autoplay loop muted playsinline></video>
                            <div class="trailerunder"></div>
                        </div>
                        <div>
                            <img class="Logo" src="../Image/Project/Logo/${OverData.Logo}">
                            <p>${OverData.Description}
                            </p>
                            <h5>${OverData.Genre} · ${OverData.Tags} · ${OverData.Cible}</h5>
                            <div>
                                <img class="PEGI"
                                    src="${OverData.Moteur}">
                                <img style="padding-left: 1rem;" class="PEGI"
                                    src="${OverData.Pegi}">
                            </div>
                        </div>`;
        Overview.innerHTML = NewOver;

        const ContData = data.Section[1].Content;
        const NewContext = `<H1>CONTEXT & CHALLENGE</H1>
                            ${ContData.Description}
                            <div class="gridBox" style="grid-template-columns: 2fr 1fr;">
                                <div>
                                    ${ContData.Challenge}
                                </div>
                                <img src="../Image/${ContData.Illustration}" alt="illustration">
                            </div>`
        Context.innerHTML = NewContext;

        const AnnaData = data.Section[2].Content;
        const NewAnna = `<h1 style="text-align: right;">ANALYSE</h1>
                        <div class="gridBox" style="grid-template-columns: 1fr 2fr;">
                            <img src="../Image/${AnnaData.Illustration}" alt="illustration">
                            <div>
                                ${ContData.Description}
                            </div>
                        </div>`
        Annalyse.innerHTML = NewAnna;
    })
    .catch(error => console.error('Error fetch :', error))