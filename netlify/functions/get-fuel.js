const axios = require('axios');

exports.handler = async (event) => {
  const ids = event.queryStringParameters.ids; // Erwartet eine Liste von IDs, getrennt durch Komma
  const apiKey = process.env.TANKERKOENIG_API_KEY;

  if (!ids || !apiKey) {
    return { 
      statusCode: 400, 
      body: JSON.stringify({ error: 'IDs oder API-Key fehlen' }) 
    };
  }

  try {
    // Tankerkönig Multi-Abfrage
    const url = `https://creativecommons.tankerkoenig.de/json/prices.php?ids=${ids}&apikey=${apiKey}`;
    const response = await axios.get(url);

    if (response.data.ok) {
      const prices = response.data.prices;
      const idList = ids.split(',');
      
      let bestStation = null;
      let minPrice = Infinity;

      // Wir suchen die günstigste Station basierend auf Diesel (oder E10, falls gewünscht)
      idList.forEach(id => {
        const data = prices[id];
        if (data && data.status === 'open' && data.diesel < minPrice) {
          minPrice = data.diesel;
          bestStation = {
            id: id,
            diesel: data.diesel,
            e10: data.e10,
            // Ein einfacher Name-Mapper, da die Preis-API keine Namen liefert
            name: id.startsWith('51d4b') ? 'JET Lehrte' : 
                  id.startsWith('85871') ? 'JET BS Hamburger Str.' : 
                  id.startsWith('479c7') ? 'HEM Lehrte' : 
                  id.startsWith('2a884') ? 'HEM BS Celler Str.' : 'Partner-Station'
          };
        }
      });

      return {
        statusCode: 200,
        body: JSON.stringify({ status: 'ok', best: bestStation })
      };
    }

    throw new Error('Tankerkönig API Fehler');
  } catch (error) {
    return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
  }
};
