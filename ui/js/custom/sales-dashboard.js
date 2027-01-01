$(function () {
    var API_BASE = (typeof apiBaseUrl !== 'undefined' && apiBaseUrl)
        ? apiBaseUrl.replace(/\/+$/, '')
        : 'http://127.0.0.1:5050';
    var ORDER_LIST_URL = (typeof orderListApiUrl !== 'undefined' && orderListApiUrl)
        ? orderListApiUrl
        : (API_BASE + '/getAllOrders');

    var categoryRules = [
        { cat: "Fruits",          keys: ["banana", "apple", "orange", "mango", "pear", "grapes", "strawberry"] },
        { cat: "Vegetables",      keys: ["onion", "cabbage", "carrot", "potato", "tomato", "cucumber", "lettuce", "peas", "garlic", "brocoli", "broccoli"] },
        { cat: "Dairy & Eggs",    keys: ["milk", "egg", "yogurt", "cheese", "butter", "cream"] },
        { cat: "Meat & Fish",     keys: ["beef", "chicken", "pork", "sausage", "fish", "mutton"] },
        { cat: "Bakery & Grains", keys: ["bread", "rice", "pasta", "biscuit", "cake", "flour", "noodle"] },
        { cat: "Pantry",          keys: ["ketchup", "beans", "oil", "coffee", "tea", "chocolate", "salt", "sugar", "honey"] },
        { cat: "Drinks",          keys: ["water", "juice", "soda", "cola"] },
        { cat: "Household",       keys: ["eraser", "soap", "cleaner", "paper", "tissue"] }
    ];

    function escapeHtml(v) {
        return $('<div>').text(v == null ? '' : String(v)).html();
    }

    function getCategory(name) {
        var lower = (name || '').toLowerCase();
        for (var i = 0; i < categoryRules.length; i++) {
            for (var j = 0; j < categoryRules[i].keys.length; j++) {
                if (lower.indexOf(categoryRules[i].keys[j]) !== -1) {
                    return categoryRules[i].cat;
                }
            }
        }
        return "Household";
    }

    function toKsLabel(amount) {
        if (typeof formatKs === "function") return formatKs(amount);
        var num = parseFloat(amount);
        return (isNaN(num) ? 0 : Math.round(num)).toLocaleString("en-US") + " Ks";
    }

    function toIntLabel(amount) {
        if (typeof formatNumberNoDecimal === "function") return formatNumberNoDecimal(amount);
        var num = parseFloat(amount);
        return (isNaN(num) ? 0 : Math.round(num)).toLocaleString("en-US");
    }

    function parseDetails(raw) {
        if (typeof raw === "string") {
            try { raw = JSON.parse(raw); } catch (e) { raw = []; }
        }
        return Array.isArray(raw) ? raw : [];
    }

    function isSameLocalDay(dateStr) {
        if (!dateStr) return false;
        var now = new Date();
        var d = new Date(dateStr);
        if (isNaN(d.getTime())) {
            var yyyy = now.getFullYear();
            var mm = String(now.getMonth() + 1).padStart(2, '0');
            var dd = String(now.getDate()).padStart(2, '0');
            return String(dateStr).indexOf(yyyy + '-' + mm + '-' + dd) === 0;
        }
        return d.getFullYear() === now.getFullYear()
            && d.getMonth() === now.getMonth()
            && d.getDate() === now.getDate();
    }

    function setKpis(ordersCount, revenue, todaySales, items, avg) {
        $('#kpiOrders, #kpiTotalOrders').text(toIntLabel(ordersCount));
        $('#kpiRevenue, #kpiTotalRevenue').text(toKsLabel(revenue));
        $('#kpiTodaySales').text(toKsLabel(todaySales));
        $('#kpiItems, #kpiItemsSold').text(toIntLabel(items));
        $('#kpiAvg, #kpiAvgOrder').text(toKsLabel(avg));
    }

    function loadOrders() {
        $.get(ORDER_LIST_URL)
            .done(function (orders) {
                var list = Array.isArray(orders) ? orders : ((orders && orders.orders) || []);
                if (!list.length) {
                    renderEmpty();
                    return;
                }

                var totalOrders = list.length;
                var totalRevenue = 0;
                var todaySales = 0;
                var totalItems = 0;
                var categoryRevenue = {};
                var productQty = {};
                var productRevenue = {};

                $.each(list, function (i, o) {
                    var orderTotal = parseFloat(
                        o.total != null ? o.total : (o.grand_total != null ? o.grand_total : o.total_price)
                    ) || 0;
                    totalRevenue += orderTotal;

                    var orderDateRaw = o.datetime || o.order_date || o.created_at || '';
                    if (isSameLocalDay(orderDateRaw)) {
                        todaySales += orderTotal;
                    }

                    var details = parseDetails(o.order_details || o.items || o.details);
                    $.each(details, function (j, d) {
                        var qty = parseFloat(d.quantity != null ? d.quantity : d.qty) || 0;
                        var price = parseFloat(d.total_price != null ? d.total_price : d.subtotal);
                        if (isNaN(price)) {
                            price = qty * (parseFloat(d.price_per_unit != null ? d.price_per_unit : d.price) || 0);
                        }
                        totalItems += qty;

                        var pname = d.product_name || d.item_name || d.name || 'Unknown';
                        var cat = getCategory(pname);

                        categoryRevenue[cat] = (categoryRevenue[cat] || 0) + price;
                        productQty[pname] = (productQty[pname] || 0) + qty;
                        productRevenue[pname] = (productRevenue[pname] || 0) + price;
                    });
                });

                var avgOrder = totalOrders > 0 ? totalRevenue / totalOrders : 0;
                setKpis(totalOrders, totalRevenue, todaySales, totalItems, avgOrder);

                renderCategoryChart(categoryRevenue);

                var topArr = Object.keys(productQty).map(function (k) {
                    return { name: k, qty: productQty[k], revenue: productRevenue[k] };
                }).sort(function (a, b) { return b.qty - a.qty; }).slice(0, 5);

                renderTopProducts(topArr);

                var recent = list.slice().reverse().slice(0, 5);
                renderRecentOrders(recent);
            })
            .fail(function () {
                renderEmpty();
            });
    }

    function renderEmpty() {
        setKpis(0, 0, 0, 0, 0);
        $('#topProductsTable tbody').html('<tr><td colspan="4">No data</td></tr>');
        $('#recentOrdersTable tbody').html('<tr><td colspan="4">No orders yet</td></tr>');
        renderCategoryChart({});
    }

    var categoryChart = null;

    function renderCategoryChart(data) {
        var canvas = document.getElementById('categoryChart') || document.getElementById('categoryRevenueChart');
        if (!canvas || typeof Chart === 'undefined') return;

        var labels = Object.keys(data);
        var values = labels.map(function (l) { return Math.round(parseFloat(data[l]) || 0); });

        if (labels.length === 0) {
            labels = ['No Data'];
            values = [0];
        }

        var ctx = canvas.getContext('2d');
        if (categoryChart) categoryChart.destroy();

        categoryChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Revenue (Ks)',
                    data: values,
                    backgroundColor: [
                        '#1f6f8b', '#28a745', '#fd7e14', '#6f42c1',
                        '#17a2b8', '#dc3545', '#ffc107', '#20c997'
                    ],
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                var val = context.parsed && context.parsed.y != null ? context.parsed.y : context.raw;
                                return 'Revenue: ' + toKsLabel(val);
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            precision: 0,
                            callback: function (v) { return toKsLabel(v); }
                        }
                    }
                }
            }
        });
    }

    function renderTopProducts(arr) {
        if (!arr.length) {
            $('#topProductsTable tbody').html('<tr><td colspan="4">No data</td></tr>');
            return;
        }
        var html = '';
        $.each(arr, function (i, p) {
            html += '<tr>' +
                '<td><span class="rank-badge">' + (i + 1) + '</span></td>' +
                '<td>' + escapeHtml(p.name) + '</td>' +
                '<td>' + toIntLabel(p.qty) + '</td>' +
                '<td>' + toKsLabel(p.revenue) + '</td>' +
            '</tr>';
        });
        $('#topProductsTable tbody').html(html);
    }

    function renderRecentOrders(arr) {
        var html = '';
        $.each(arr, function (i, o) {
            var oid = o.order_id || o.id || (i + 1);
            var dt = o.datetime || o.order_date || o.created_at || '-';
            var cust = o.customer_name || o.customer || 'Walk-in';
            var tot = o.total != null ? o.total : (o.grand_total != null ? o.grand_total : o.total_price);
            html += '<tr>' +
                '<td>' + escapeHtml(dt) + '</td>' +
                '<td>#' + escapeHtml(oid) + '</td>' +
                '<td>' + escapeHtml(cust) + '</td>' +
                '<td style="text-align:right;">' + toKsLabel(tot) + '</td>' +
            '</tr>';
        });
        $('#recentOrdersTable tbody').html(html);
    }

    loadOrders();
});