const Project = document.querySelectorAll('.Project-Box');

fetch('https://gist.githubusercontent.com/Foste380/720adaabc2d1754840039bd6059abdfc/raw/IndexContent.json')
    .then(response => response.json())
    .then(data => {
        Project.forEach((element, index) => {
            const ProjContent = data.sections[0].projet[index];
            if (!ProjContent) return;

            var Membre = "";

            if (ProjContent.Etudiant === 1) {
                Membre = "Seul"
            }
            else if (ProjContent.Corp) {
                Membre = `${ProjContent.Etudiant} ${ProjContent.Corp}`
            }
            else {
                Membre = `${ProjContent.Etudiant} Etudiants`
            }

            var Size = "";
            if (ProjContent.Size) {
                Size = `font-size: ${ProjContent.Size}px;`;
            }

            const NewContent = `<img class="Entreprise-Logo" src="${ProjContent.Entreprise}">
                                <img class="Project-Illstration" src="${ProjContent.Illustration}">
                                <div class="Project-1-text">
                                    <h5>${ProjContent.Role}</h5>
                                    <h4 style="color :rgb(${ProjContent.Color}); font-family: '${ProjContent.Font}'; ${Size}">${ProjContent.Titre}</h4>
                                    <p>${ProjContent.Genre} · ${ProjContent.Moteur} · ${Membre}</p>
                                </div>`;

            element.innerHTML = NewContent;
            element.href = `Details/Project.html?id=${ProjContent.Id}`
        })

    })
    .catch(error => console.error('Error fetch :', error));