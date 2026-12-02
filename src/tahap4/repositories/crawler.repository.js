import db from '../config/db.js';


const savePortal = async (hostname, urlPortal ) => {
    const sql = `
        INSERT INTO portals(name, site_url)
        VALUES (?, ?)
    `
    const [result] = await db.execute(sql, [hostname, urlPortal])

    return result.insertId
}

const getPortal = async (site_url) => {
    const sql = `
        SELECT id, name, site_url
        FROM portals
        WHERE site_url = ?
    `

    const [rows] = await db.execute(sql, [site_url])
    return rows[0]
}



const saveSitemaps = async (portal_id, url) => {
    const sql = `
        INSERT INTO sitemaps(portal_id, url, last_crawling)
        VALUES(?, ?, NOW())
    `

    const result = await db.execute(sql, [portal_id, url])
    return {
        id: portal_id,
        url: url
    }

}

const getSitemaps = async (url) => {
     const sql = `
        SELECT id, portal_id, url 
        FROM sitemaps
        WHERE url = ?
     `

     const [rows] = await db.execute(sql, [url])
     return rows[0]
}



// const saveArtikel = async (data) => {

//     console.log('TITLE INSERT:', data.news?.title ?? null);
// console.log('DATE INSERT:', data.news?.publication_date ?? null);

//     const sql = `
//         INSERT INTO content_results (
//             sitemap_id,
//             content_url,
//             title,
//             description,
//             date,
//             keywords,
//             content,
//             meta_data,
//             lastmod,
//             image            
//         )
//         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
//     `;

//     const [result] = await db.execute(sql, [
//         data.sitemap_id,
//         data.loc,
//         data.news?.title ?? null,
//         data.description ?? null,
//         data.news?.publication_date ?? null,
//         JSON.stringify(data.news?.keywords ?? []),
//         data.content,
//         data.meta_data,
//         data.lastmod,
//         data.image,
//     ]);

//     return result;
// };


const saveArtikel = async (data) => {

    const sql = `
        INSERT INTO content_results (
            sitemap_id,
            content_url,
            title,
            description,
            date,
            keywords,
            content,
            meta_data,
            lastmod,
            image
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
        data.sitemap_id ?? null,
        data.loc ?? null,
        data.news?.title ?? null,
        data.description ?? null,
        data.news?.publication_date?.slice(0, 10) ?? null,
        JSON.stringify(data.news?.keywords ?? []),
        data.content ?? null,
        data.meta_data ?? null,
        data.lastmod ?? null,
        data.image ?? null
    ];

    console.log('PARAMETER INSERT:', values);

    const [result] = await db.execute(sql, values);

    return result;
};



const getArtikel = async (loc, sitemap_id) => {
    const [rows] = await db.execute(`
        SELECT *
        FROM content_results
        WHERE content_url = ?
        AND sitemap_id = ?
        LIMIT 1
    `, [loc, sitemap_id]);

    return rows[0] || null;
};



const updateArtikel = async (data) => {

    const sql = `
        UPDATE content_results
        SET
            title = ?,
            date = ?,
            description = ?,
            content = ?,
            meta_data = ?,
            keywords = ?
        WHERE content_url = ?
        AND sitemap_id = ?
    `;

    const [result] = await db.execute(sql, [
        data.title,
        data.date,
        data.description,
        data.content,
        data.meta_data,
        data.keywords,
        data.loc,
        data.sitemap_id
    ]);

    return result;
};


export default {
    savePortal,
    getPortal,
    saveSitemaps,
    getSitemaps,
    saveArtikel,
    getArtikel,
    updateArtikel,
};

