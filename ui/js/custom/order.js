$(function () {
    var API_BASE = (typeof apiBaseUrl !== 'undefined' && apiBaseUrl)
        ? apiBaseUrl.replace(/\/+$/, '')
        : 'http://127.0.0.1:5050';
    var PRODUCT_LIST_URL = (typeof productListApiUrl !== 'undefined' && productListApiUrl)
        ? productListApiUrl
        : (API_BASE + '/getProducts');
    var ORDER_SAVE_URL = (typeof orderSaveApiUrl !== 'undefined' && orderSaveApiUrl)
        ? orderSaveApiUrl
        : (API_BASE + '/insertOrder');

    var ROW_TEMPLATE = null;

    function toKsLabel(amount) {
        if (typeof formatKs === "function") return formatKs(amount);
        var num = parseFloat(amount);
        return (isNaN(num) ? 0 : Math.round(num)).toLocaleString("en-US") + " Ks";
    }

    function toIntValue(amount) {
        if (typeof formatNumberNoDecimal === "function") return formatNumberNoDecimal(amount);
        var num = parseFloat(amount);
        return (isNaN(num) ? 0 : Math.round(num)).toString();
    }

    function parseNum(val) {
        if (typeof parseNumericValue === "function") return parseNumericValue(val);
        var n = parseFloat(String(val == null ? "" : val).replace(/,/g, ""));
        return isNaN(n) ? 0 : n;
    }

    function captureTemplate() {
        if (ROW_TEMPLATE) return ROW_TEMPLATE;
        var $first = $('#itemsInOrder .product-box').first();
        if ($first.length) {
            ROW_TEMPLATE = $first.clone();
            ROW_TEMPLATE.removeClass('hidden');
        }
        return ROW_TEMPLATE;
    }

    function getOrderRows() {
        var $items = $('#itemsInOrder .product-item');
        if ($items.length) return $items;
        return $('#itemsInOrder .product-box');
    }

    function loadProductsIntoSelect($select) {
        $.get(PRODUCT_LIST_URL)
            .done(function (response) {
                if (!Array.isArray(response) || !response.length) {
                    $select.html('<option value="">No products available</option>');
                    return;
                }
                var opts = '<option value="">--Select--</option>';
                $.each(response, function (i, p) {
                    opts += '<option value="' + p.product_id + '" data-price="' + p.price_per_unit + '">' +
                        p.name + ' (' + toKsLabel(p.price_per_unit) + ')</option>';
                });
                $select.html(opts);
            })
            .fail(function () {
                $select.html('<option value="">Failed to load products</option>');
            });
    }

    captureTemplate();

    $('#addMoreButton').off('click').on('click', function () {
        var $source = $('#itemsInOrder .product-box').first().length
            ? $('#itemsInOrder .product-box').first()
            : captureTemplate();
        if (!$source || !$source.length) return;

        var $template = $source.clone();
        $template.removeClass('hidden');
        $template.find('select.cart-product').html('<option value="">Loading...</option>');
        $template.find('.product-price').val(0);
        $template.find('.product-total').val(0);
        $template.find('.product-qty').val(1);
        $template.find('.product-item').removeAttr('data-base-price');
        $template.removeAttr('data-base-price');

        $('#itemsInOrder').append($template);
        loadProductsIntoSelect($template.find('select.cart-product'));
    });

    $(document).on('change', 'select.cart-product', function () {
        var $row = $(this).closest('.product-item, .product-box');
        var price = parseNum($(this).find('option:selected').data('price'));
        $row.removeAttr('data-base-price');
        $row.find('.product-price').val(Math.round(price));
        recalcRow($row);
        recalcGrandTotal();
    });

    $(document).on('input', '.product-qty', function () {
        var $row = $(this).closest('.product-item, .product-box');
        recalcRow($row);
        recalcGrandTotal();
    });

    $(document).on('input', '.product-total', function () {
        recalcGrandTotal();
    });

    $(document).on('click', '.remove-row', function () {
        var $rows = $('#itemsInOrder .product-box');
        var $target = $(this).closest('.product-item, .product-box');
        if ($rows.length <= 1) {
            $target.find('select.cart-product').val('');
            $target.find('.product-price').val(0);
            $target.find('.product-qty').val(1);
            $target.find('.product-total').val(0);
            $target.removeAttr('data-base-price');
        } else {
            $target.remove();
        }
        recalcGrandTotal();
    });

    function recalcRow($row) {
        var price = parseNum($row.find('.product-price').val());
        var qty = parseNum($row.find('.product-qty').val());
        var total = Math.round(price * qty);
        $row.find('.product-total').val(total);
    }

    function recalcGrandTotal() {
        var total = 0;
        getOrderRows().each(function () {
            total += parseNum($(this).find('.product-total').val());
        });
        $('#product_grand_total').val(toIntValue(total));
    }

    var isSubmittingOrder = false;

    $('#saveOrder').off('click').on('click', function () {
        if (isSubmittingOrder) return;

        var customerName = ($('#customerName').val() || '').trim();
        if (!customerName) {
            alert('Please enter customer name.');
            return;
        }

        var orderDetails = [];
        var grandTotal = 0;

        getOrderRows().each(function () {
            var $row = $(this);
            var $select = $row.find('select.cart-product');
            var productId = $select.val();
            var qty = parseNum($row.find('.product-qty').val());
            var basePrice = parseNum($row.attr('data-base-price'));
            var unitPrice = isFinite(basePrice) && basePrice > 0
                ? basePrice
                : (parseNum($select.find('option:selected').data('price')) || parseNum($row.find('.product-price').val()));
            var itemTotal = Math.round(unitPrice * qty);

            if (!productId || qty <= 0) return;

            var labelText = ($select.find('option:selected').text() || '').replace(/\s*\([^)]*\)\s*$/, '').trim();

            orderDetails.push({
                product_id: productId,
                name: labelText || 'Item',
                quantity: qty,
                price_per_unit: Math.round(unitPrice),
                total_price: itemTotal
            });
            grandTotal += itemTotal;
        });

        if (!orderDetails.length) {
            alert('Please add at least one product.');
            return;
        }

        var payload = {
            customer_name: customerName,
            grand_total: Math.round(grandTotal),
            total: Math.round(grandTotal),
            order_details: orderDetails
        };

        isSubmittingOrder = true;
        $('#saveOrder').prop('disabled', true).text('Saving...');

        $.post(ORDER_SAVE_URL, { data: JSON.stringify(payload) })
            .done(function (resp) {
                if (resp && resp.error) {
                    alert('Failed to save order: ' + resp.error);
                    isSubmittingOrder = false;
                    $('#saveOrder').prop('disabled', false).text('Save');
                    return;
                }
                window.location.href = 'index.html';
            })
            .fail(function () {
                alert('Failed to save order. Check API connection.');
                isSubmittingOrder = false;
                $('#saveOrder').prop('disabled', false).text('Save');
            });
    });
});