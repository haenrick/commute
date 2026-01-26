const fetch = require('node-fetch');

exports.handler = async (event) => {
    const ids = event.queryStringParameters.ids;
    const apiKey = process.env.TK_API_KEY; // Greift auf Netlify Variable zu

    try {
        const response = await fetch(`https://creativecommons.org/tankerkoenig/otjs/detail.php?id=${ids.split(',')[0]}&apikey=${apiKey}`);
        const data = await response.json();

        // Da die Tankerkönig API oft nur eine Station pro Call liefert, 
        // vereinfachen wir hier die Logik für dein Frontend:
        if (data.status === 'ok') {
            return {
                statusCode: 200,
                body: JSON.stringify({
                    status: 'ok',
                    best: {
                        name: data.station.name,
                        e10: data.station.e10,
                        diesel: data.station.diesel
                    }
                })
            };
        }
        throw new Error('API Status nicht ok');
    } catch (error) {
        return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    }
};
