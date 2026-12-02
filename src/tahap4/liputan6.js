// https://www.liputan6.com/sitemap.xml
import crawler from "./crawler.js";

import axios from "axios";

const crawlLiputan6 = () => {
    return crawler.ambilData("liputan6", "https://www.liputan6.com/sitemap.xml")
}

crawlLiputan6()
export default crawlLiputan6;

