var DEFAULT_TUNNEL_API_URL = "https://informational-nasa-ben-theater.trycloudflare.com";

var apiBaseUrl = (function () {
    // 1. Allow override via ?api=https://... in URL or saved localStorage
    try {
        var params = new URLSearchParams(window.location.search);
        var qApi = params.get("api");
        if (qApi) {
            var cleanQApi = qApi.trim().replace(/\/+$/, "");
            localStorage.setItem("gsms_api_base_v1", cleanQApi);
            return cleanQApi;
        }
        var saved = localStorage.getItem("gsms_api_base_v1");
        if (saved && /^https?:\/\//i.test(saved)) {
            return saved.trim().replace(/\/+$/, "");
        }
    } catch (e) {}

    // 2. Local PC development -> use port 5050
    var host = window.location.hostname || "127.0.0.1";
    var protocol = window.location.protocol === "https:" ? "https:" : "http:";
    if (host === "localhost" || host === "127.0.0.1") {
        return protocol + "//" + host + ":5050";
    }

    // 3. LAN IP testing (e.g. 192.168.x.x on same Wi-Fi)
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
        return protocol + "//" + host + ":5050";
    }

    // 4. Public ngrok/HTTPS fallback -> always point to Cloudflare API tunnel
    return DEFAULT_TUNNEL_API_URL;
})();

var productListApiUrl = apiBaseUrl + "/getProducts";
var uomListApiUrl = apiBaseUrl + "/getUOM";
var productSaveApiUrl = apiBaseUrl + "/insertProduct";
var productUpdateApiUrl = apiBaseUrl + "/updateProduct";
var productDeleteApiUrl = apiBaseUrl + "/deleteProduct";
var orderListApiUrl = apiBaseUrl + "/getAllOrders";
var orderSaveApiUrl = apiBaseUrl + "/insertOrder";
var orderDeleteApiUrl = apiBaseUrl + "/deleteOrder";

function formatKs(amount) {
    var num = parseFloat(amount);
    if (isNaN(num)) return "0 Ks";
    return Math.round(num).toLocaleString("en-US") + " Ks";
}

function formatNumberNoDecimal(amount) {
    var num = parseFloat(amount);
    if (isNaN(num)) return "0";
    return Math.round(num).toLocaleString("en-US");
}

function callApi(method, url, data) {
    return $.ajax({
        method: method,
        url: url,
        data: data
    });
}

function productDropDown(rate) {
    var selector = $("#productList");
    selector.empty();
    selector.append('<option value="">--Select--</option>');
    $.get(productListApiUrl, function (response) {
        if (response) {
            $.each(response, function (index, product) {
                selector.append(
                    '<option value="' + product.product_id + '" data-price="' + product.price_per_unit + '">' +
                    product.name + '</option>'
                );
            });
        }
    });
}