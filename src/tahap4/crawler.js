import axios from "axios";
import fs from "node:fs/promises";
import path from 'node:path';


import crawlerRepository from './repositories/crawler.repository.js'

// Mengambil value dari XML
const ambilValue = (xml, tag) => {
    const regex = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`);

    return xml.match(regex)?.[1]
        ?.replace(/<!\[CDATA\[|\]\]>/g, "")
        ?.replace(/&lt;!\[CDATA\[/g, "")
        ?.replace(/\]\]&gt;/g, "")
        ?.trim()
        ?.replace(/\s+/g, " ");
};

//ambil description dan content,

const ambilMetaDesc = async (url) => {
    try {
        const { data } = await axios.get(url);

        // Mengambil description
        const description = data.match(
            /<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i
        )?.[1] || null;

        // Mengambil content dari article atau body
        const htmlContent = data.match(
            /<article[^>]*>([\s\S]*?)<\/article>/i
        )?.[1] || data.match(
            /<body[^>]*>([\s\S]*?)<\/body>/i
        )?.[1] || null;

        const content = htmlContent
            ?.replace(/<script[\s\S]*?<\/script>/gi, '')
            .replace(/<style[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/\s+/g, ' ')
            .trim() || null;

        // Mengambil seluruh metadata
        const meta_data = [
            ...(data.match(/<meta\b[^>]*>/gi) || [])
        ];

        return {
            description,
            content,
            meta_data: JSON.stringify(meta_data)
        };

    } catch (error) {
        console.error(`Gagal mengambil data: ${url}`, error.message);

        return {
            description: null,
            content: null,
            meta_data: null
        };
    }
};




// Function utama
const ambilData = async (name, url) => {

    console.log(name, url);

    if (!url) {
        throw new Error("URL tidak ditemukan dalam XML");
    }

    try {

        // 1. Periksa portal
        let portal = await crawlerRepository.getPortal(url);

        if (!portal) {
            const parsedUrl = new URL(url);
            const hostname = parsedUrl.hostname;

            portal = await crawlerRepository.savePortal(hostname, url);
        } else {
            console.log("Portal sudah tersedia:", portal.name);
        }

        console.log(`--- Memulai scraping: ${name}`);
        console.log(`URL: ${url}`);
        console.log('--------------------------');

        // 2. Ambil sitemap utama
        const { data } = await axios.get(url);

        const dataBaru = [...data.matchAll(
            /<sitemap>\s*<loc>(.*?)<\/loc>\s*<lastmod>(.*?)<\/lastmod>\s*<\/sitemap>/gs
        )].map(item => ({
            loc: item[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim(),
            lastmod: item[2].replace(/<!\[CDATA\[|\]\]>/g, "").trim()
        }));

        // 3. Proses setiap sitemap
        for (const link of dataBaru) {

            const url_sitemap = link.loc;

            // Periksa sitemap di database
            let sitemaps = await crawlerRepository.getSitemaps(url_sitemap);

            if (!sitemaps) {

                console.log(`Sitemap baru ditemukan: ${url_sitemap}`);

                sitemaps = await crawlerRepository.saveSitemaps(
                    portal.id,
                    url_sitemap
                );

            } else {

                console.log(`Sitemap sudah tersedia: ${url_sitemap}`);
            }

            // 4. Ambil isi sitemap
            const { data: sitemapData } = await axios.get(url_sitemap);

            const dataParse = [...sitemapData.matchAll(
                /<url>(.*?)<\/url>/gs
            )];

            // 5. Parsing data XML
            const newDataParse = dataParse.map(item => {

                const dataHasil = item[1];

                const myDate = (value) => {

                    if (!value) return null;

                    const date = new Date(value);

                    if (isNaN(date.getTime())) {
                        return null;
                    }

                    return date.toISOString()
                        .slice(0, 19)
                        .replace('T', ' ');
                };

                return {

                    loc: ambilValue(dataHasil, "loc") || null,

                    lastmod: myDate(
                        ambilValue(dataHasil, "lastmod")
                    ),

                    image: ambilValue(dataHasil, "image:loc") || null,

                    news: ambilValue(dataHasil, "news:news") ? {

                        publication: {
                            name: ambilValue(dataHasil, "news:name") || null,
                            language: ambilValue(dataHasil, "news:language") || null
                        },

                        publication_date: myDate(
                            ambilValue(dataHasil, "news:publication_date")
                        ),

                        title: ambilValue(dataHasil, "news:title") || null,

                        keywords: ambilValue(dataHasil, "news:keywords")
                            ?.split(',')
                            .map(item => item.trim()) || null

                    } : null
                };
            });

            // 6. Proses setiap artikel
            for (const file of newDataParse) {

                console.log('Memproses:', file.loc);

                // 1. Periksa artikel di database
                let artikel = await crawlerRepository.getArtikel(
                    file.loc,
                    sitemaps.id
                );

                // 2. Jika artikel belum ada, simpan
                if (!artikel) {

                    console.log('Artikel baru ditemukan');

                    await crawlerRepository.saveArtikel({
                        sitemap_id: sitemaps.id,
                        loc: file.loc,
                        title: null,
                        date: null,
                        description: null,
                        keywords: null,
                        content: null,
                        meta_data: null,
                        lastmod: file.lastmod,
                        image: file.image
                    });

                    artikel = await crawlerRepository.getArtikel(
                        file.loc,
                        sitemaps.id
                    );

                } else {
                    console.log('Artikel sudah tersedia');
                }

                if (!artikel) {
                    console.log('Artikel gagal ditemukan setelah INSERT');
                    continue;
                }

                // 3. Periksa title dan date
                let title = artikel.title;
                let date = artikel.date;

                if (!title && file.news?.title) {
                    title = file.news.title;
                }

                if (!date && file.news?.publication_date) {
                    date = file.news.publication_date.slice(0, 10);
                }

                // 4. Periksa description, content dan metadata
                let description = artikel.description;
                let content = artikel.content;
                let meta_data = artikel.meta_data;

                // Ambil HTML hanya jika ada data yang kosong
                if (!description || !content || !meta_data) {

                    console.log('Mengambil metadata:', file.loc);

                    const meta = await ambilMetaDesc(file.loc);

                    if (!description && meta.description) {
                        description = meta.description;
                    }

                    if (!content && meta.content) {
                        content = meta.content;
                    }

                    if (!meta_data && meta.meta_data) {
                        meta_data = meta.meta_data;
                    }
                }

                // 5. Update artikel
                await crawlerRepository.updateArtikel({
                    sitemap_id: sitemaps.id,
                    loc: file.loc,
                    title: title,
                    date: date,
                    description: description,
                    content: content,
                    meta_data: meta_data,
                    keywords: artikel.keywords
                });

                console.log('Selesai:', file.loc);
            }

        }

        console.log(`--- Selesai scraping: ${name} ---`);

    } catch (error) {

        console.error("Crawler error:", error);
    }
};


export default {ambilData}