var DEFAULT_TUNNEL_API_URL = "https://informational-nasa-ben-theater.trycloudflare.com";

var apiBaseUrl = (function () {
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

    var host = window.location.hostname || "127.0.0.1";
    var protocol = window.location.protocol === "https:" ? "https:" : "http:";
    if (host === "localhost" || host === "127.0.0.1") {
        return protocol + "//" + host + ":5050";
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
        return protocol + "//" + host + ":5050";
    }

    return DEFAULT_TUNNEL_API_URL;
})();

window.API_BASE_URL = apiBaseUrl;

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

function parseNumericValue(val) {
    if (typeof val === "number") return isFinite(val) ? val : 0;
    var cleaned = String(val == null ? "" : val).replace(/,/g, "").trim();
    var num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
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
    if (!selector.length) return;
    selector.empty();
    selector.append('<option value="">--Select--</option>');
    $.get(productListApiUrl)
        .done(function (response) {
            if (!Array.isArray(response)) return;
            $.each(response, function (index, product) {
                selector.append(
                    '<option value="' + product.product_id + '" data-price="' + product.price_per_unit + '">' +
                    product.name + '</option>'
                );
            });
        })
        .fail(function () {
            selector.append('<option value="" disabled>Failed to load products</option>');
        });
}