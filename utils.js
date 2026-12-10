function sendQuery(command, number = ' ', optional = ' ') {
    inputCLI.value = `${command}  ${number}  ${optional}`
    console.log(inputCLI.value)
    buttonCLI.click()
}

// Скільки максимум чекати на відповідь Asterisk, перш ніж здатися.
const RESPONSE_TIMEOUT_MS = 5000

// Текст виводу так, як його бачить людина: без наших вставок (.lazy-decor — kick-кнопки,
// підсумок). Про запас: <br> → \n і &nbsp; → пробіл. Зараз FreePBX кладе в <pre> текст
// з \n, але якщо колись почне ламати рядки <br>-ами, у textContent вони зникнуть, і
// рядки таблиці злипнуться («No50002»).
function outputText(pre) {
    if (!pre) return ''
    const clone = pre.cloneNode(true)
    clone.querySelectorAll('.lazy-decor').forEach(el => el.remove())
    clone.querySelectorAll('br').forEach(br => br.replaceWith('\n'))
    return clone.textContent.replace(/ /g, ' ')
}

// Надсилає команду і чекає, поки FreePBX оновить pre[2]. Фіксованої паузи немає:
// Promise завершується одразу, щойно з'являється відповідь.
// Повертає текст відповіді або null, якщо:
//   • Asterisk не відповів за RESPONSE_TIMEOUT_MS;
//   • поки ми чекали, у CLI надіслали ІНШУ команду (тоді відповідь уже не наша).
//
// pre[2] очищаємо ПЕРЕД надсиланням. Так будь-який непорожній текст точно є новою
// відповіддю, навіть коли вона збігається зі старою і навіть коли FreePBX оновлює
// вміст на місці, а не замінює сам <pre>. Слухаємо document.body з тієї ж причини,
// що й підсвітка: FreePBX міняє <pre> на новий node.
// Використовує lastSentCommand з main.js (спільний script-scope).
function sendAndWait(command, number = ' ', optional = ' ') {
    document.querySelectorAll('pre')[2].textContent = ''

    return new Promise(resolve => {
        let myCommand
        let timer
        const observer = new MutationObserver(() => check())

        const finish = (result) => {
            observer.disconnect()
            clearTimeout(timer)
            resolve(result)
        }

        // Що лежало у виводі одразу після кліку. Справжній FreePBX (asterisk-cli.js) на клік
        // СИНХРОННО ставить <pre>Loading...</pre>, а відповідь з $.post кладе пізніше новим
        // <pre>. Тож цей стан — заглушка, а не відповідь; чекаємо на наступну зміну.
        // Раніше сюди потрапляв «Loading...» → «Зараз немає конференцій».
        let baseNode
        let baseText

        const check = () => {
            if (lastSentCommand !== myCommand) return finish(null)
            const pre = document.querySelectorAll('pre')[2]
            const text = outputText(pre)
            if (pre !== baseNode) {
                // Новий <pre> = відповідь FreePBX, навіть порожня (originate нічого не друкує).
                if (pre) finish(text)
            } else if (text !== baseText && text.trim() !== '') {
                // Той самий node, але з'явився текст (вивід оновили на місці).
                finish(text)
            }
        }

        observer.observe(document.body, { childList: true, characterData: true, subtree: true })
        timer = setTimeout(() => {
            console.warn(`Asterisk не відповів за ${RESPONSE_TIMEOUT_MS} мс: ${myCommand}`)
            finish(null)
        }, RESPONSE_TIMEOUT_MS)

        sendQuery(command, number, optional)
        myCommand = lastSentCommand
        // Обробник FreePBX уже відпрацював усередині click() — фіксуємо заглушку.
        baseNode = document.querySelectorAll('pre')[2]
        baseText = outputText(baseNode)
    })
}
