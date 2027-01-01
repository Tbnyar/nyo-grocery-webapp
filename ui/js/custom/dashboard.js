$(function () {
    var ORDERS_CACHE = [];

    function isLocalHost() {
        var h = window.location.hostname || '';
        return h === '127.0.0.1' || h === 'localhost';
    }

    function isBrokenTunnelUrl(url) {
        return !url || url.indexOf('informational-nasa-b.lare.com') !== -1;
    }

    function getApiCandidates() {
        var list = [];
        try {
            var params = new URLSearchParams(window.location.search || '');
            var qApi = params.get('api');
            if (qApi && !isBrokenTunnelUrl(qApi)) {
                list.push(qApi.trim().replace(/\/+$/, ''));
            }
            var saved = localStorage.getItem('gsms_api_base_v1');
            if (saved && !isBrokenTunnelUrl(saved)) {
                list.push(saved.trim().replace(/\/+$/, ''));
            }
        } catch (e) {}

        if (isLocalHost()) {
            list.push('http://127.0.0.1:5050');
            list.push('http://127.0.0.1:5000');
        }
        if (typeof orderListApiUrl === 'string' && orderListApiUrl && !isBrokenTunnelUrl(orderListApiUrl)) {
            list.push(orderListApiUrl.replace(/\/getAllOrders.*$/i, '').replace(/\/+$/, ''));
        }
        if (typeof window.API_BASE_URL === 'string' && !isBrokenTunnelUrl(window.API_BASE_URL)) {
            list.push(window.API_BASE_URL.replace(/\/+$/, ''));
        }
        if (!isLocalHost() && typeof window.DEFAULT_TUNNEL_API_URL === 'string' && !isBrokenTunnelUrl(window.DEFAULT_TUNNEL_API_URL)) {
            list.push(window.DEFAULT_TUNNEL_API_URL.replace(/\/+$/, ''));
        }
        if (!list.length) {
            list.push('http://127.0.0.1:5050');
        }
        return list.filter(function (v, i) { return v && list.indexOf(v) === i; });
    }

    var API_CANDIDATES = getApiCandidates();
    var ACTIVE_API_BASE = API_CANDIDATES[0];

    function escapeHtml(value) {
        return $('<div>').text(value == null ? '' : String(value)).html();
    }

    function toKsLabel(amount) {
        if (typeof formatKs === 'function') return formatKs(amount);
        var num = parseFloat(amount);
        return (isNaN(num) ? 0 : Math.round(num)).toLocaleString('en-US') + ' Ks';
    }

    function normalizeItems(order) {
        var raw = (order && (order.order_details || order.items || order.details || order.products)) || [];
        if (typeof raw === 'string') {
            try { raw = JSON.parse(raw); } catch (e) { raw = []; }
        }
        if (!Array.isArray(raw)) return [];

        return raw.map(function (it) {
            var qty = parseFloat(it.quantity != null ? it.quantity : (it.qty != null ? it.qty : 1)) || 1;
            var lineTotal = parseFloat(it.total_price != null ? it.total_price : (it.subtotal != null ? it.subtotal : NaN));
            var unitPrice = parseFloat(
                it.price_per_unit != null ? it.price_per_unit :
                (it.unit_price != null ? it.unit_price : (it.price != null ? it.price : 0))
            );
            if (isNaN(lineTotal)) lineTotal = unitPrice * qty;
            if (!unitPrice && qty) unitPrice = lineTotal / qty;

            return {
                name: it.product_name || it.name || it.item_name || ('Product #' + (it.product_id || '')),
                qty: qty,
                unitPrice: unitPrice,
                lineTotal: lineTotal
            };
        });
    }

    function renderModalItems(items) {
        var $tbody = $('#orderItemsTable tbody');
        if (!$tbody.length) return;
        if (!items.length) {
            $tbody.html('<tr><td colspan="4" class="text-center text-muted">No item details found for this order.</td></tr>');
            return;
        }
        var html = items.map(function (it) {
            return '<tr>' +
                '<td>' + escapeHtml(it.name) + '</td>' +
                '<td>' + escapeHtml(it.qty) + '</td>' +
                '<td>' + toKsLabel(it.unitPrice) + '</td>' +
                '<td>' + toKsLabel(it.lineTotal) + '</td>' +
            '</tr>';
        }).join('');
        $tbody.html(html);
    }

    function openOrderDetails(index) {
        var order = ORDERS_CACHE[index];
        if (!order) return;

        var orderId = order.order_id != null ? order.order_id : (order.id != null ? order.id : '');
        var customer = order.customer_name || order.customer || 'Walk-in Customer';
        var dateText = order.datetime || order.order_date || order.created_at || order.date || '-';
        var total = order.total != null ? order.total : (order.total_cost != null ? order.total_cost : 0);

        $('#orderDetailsTitle').text('Order #' + orderId + ' — ' + customer);
        $('#detailCustomer').text(customer);
        $('#detailOrderId').text('#' + orderId);
        $('#detailDate').text(dateText);
        $('#detailTotal').text(toKsLabel(total));

        var items = normalizeItems(order);
        renderModalItems(items);

        if ($('#orderDetailsModal').length && typeof $('#orderDetailsModal').modal === 'function') {
            $('#orderDetailsModal').modal('show');
        }

        if (!items.length && orderId !== '') {
            $.get(ACTIVE_API_BASE + '/getOrderDetails', { order_id: orderId })
                .done(function (res) {
                    var list = Array.isArray(res) ? res : ((res && (res.items || res.order_details)) || []);
                    var normalized = normalizeItems({ order_details: list });
                    if (normalized.length) {
                        order.order_details = normalized;
                        renderModalItems(normalized);
                    }
                });
        }
    }

    function renderOrdersTable(orders) {
        ORDERS_CACHE = Array.isArray(orders) ? orders : [];
        var $table = $('#ordersTable').length ? $('#ordersTable') : $('table').first();
        var $tbody = $table.find('tbody');
        if (!$tbody.length) return;

        if (!ORDERS_CACHE.length) {
            $tbody.html('<tr><td colspan="5" class="text-center">No orders found.</td></tr>');
            return;
        }

        var html = '';
        var totalCost = 0;

        $.each(ORDERS_CACHE, function (index, order) {
            var orderId = order.order_id != null ? order.order_id : (order.id != null ? order.id : index);
            var total = parseFloat(order.total != null ? order.total : (order.total_cost || 0)) || 0;
            var customer = order.customer_name || order.customer || 'Walk-in Customer';
            var dateText = order.datetime || order.order_date || order.created_at || order.date || '-';
            totalCost += total;

            html += '<tr class="order-row" data-id="' + escapeHtml(orderId) + '" data-index="' + index + '">' +
                '<td>' + escapeHtml(dateText) + '</td>' +
                '<td>#' + escapeHtml(orderId) + '</td>' +
                '<td>' + escapeHtml(customer) + '</td>' +
                '<td>' + toKsLabel(total) + '</td>' +
                '<td>' +
                    '<button type="button" class="btn btn-xs btn-info view-order-btn" data-index="' + index + '">Details</button> ' +
                    '<span class="btn btn-xs btn-danger delete-order" title="Delete Order">&#10005;</span>' +
                '</td>' +
            '</tr>';
        });

        html += '<tr><td colspan="3" style="text-align: end"><b>Total</b></td>' +
            '<td><b>' + toKsLabel(totalCost) + '</b></td><td></td></tr>';

        $tbody.empty().html(html);
    }

    function tryFetchOrders(idx) {
        API_CANDIDATES = getApiCandidates();
        if (idx >= API_CANDIDATES.length) {
            var $tbody = ($('#ordersTable').length ? $('#ordersTable') : $('table').first()).find('tbody');
            $tbody.html('<tr><td colspan="5" class="text-center text-danger">Cannot connect to API (/getAllOrders). Check tunnel or ?api= URL.</td></tr>');
            return;
        }
        var base = API_CANDIDATES[idx];
        $.get(base + '/getAllOrders')
            .done(function (response) {
                ACTIVE_API_BASE = base;
                var list = Array.isArray(response) ? response : ((response && response.orders) || []);
                renderOrdersTable(list);
            })
            .fail(function () {
                tryFetchOrders(idx + 1);
            });
    }

    window.loadOrders = function () {
        tryFetchOrders(0);
    };

    $(document).on('click', '#ordersTable tbody tr.order-row, .view-order-btn', function (e) {
        if ($(e.target).closest('.delete-order').length) return;
        e.stopPropagation();
        var index = Number($(this).data('index'));
        if (!isNaN(index)) {
            openOrderDetails(index);
        }
    });

    $(document).on('click', '.delete-order', function (e) {
        e.stopPropagation();
        var tr = $(this).closest('tr');
        var order_id = tr.data('id');
        if (order_id == null || order_id === '') return;
        if (!confirm('Are you sure you want to delete order #' + order_id + '?')) return;

        var deleteUrl = (typeof orderDeleteApiUrl === 'string' && orderDeleteApiUrl && !isBrokenTunnelUrl(orderDeleteApiUrl) && !isLocalHost())
            ? orderDeleteApiUrl
            : (ACTIVE_API_BASE + '/deleteOrder');

        var req = (typeof callApi === 'function' && !isLocalHost())
            ? callApi('POST', deleteUrl, { order_id: order_id })
            : $.post(deleteUrl, { order_id: order_id });

        req.done(function (resp) {
            if (resp && resp.error) {
                alert('Failed to delete order: ' + resp.error);
                return;
            }
            window.loadOrders();
        }).fail(function () {
            alert('Failed to delete order.');
        });
    });

    window.loadOrders();
});