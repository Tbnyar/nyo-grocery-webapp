$(function () {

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

    function getOrderRows() {
        var $items = $('#itemsInOrder .product-item');
        if ($items.length) return $items;
        return $('#itemsInOrder .product-box');
    }

    function loadProductsIntoSelect($select) {
        $.get(productListApiUrl, function (response) {
            if (!response || !response.length) return;
            var opts = '<option value="">--Select--</option>';
            $.each(response, function (i, p) {
                opts += '<option value="' + p.product_id + '" data-price="' + p.price_per_unit + '">' +
                    p.name + ' (' + toKsLabel(p.price_per_unit) + ')</option>';
            });
            $select.html(opts);
        });
    }

    $('#addMoreButton').off('click').on('click', function () {
        var $template = $('.product-box').first().clone();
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
        var price = parseFloat($(this).find('option:selected').data('price')) || 0;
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
        $(this).closest('.product-item, .product-box').remove();
        recalcGrandTotal();
    });

    function recalcRow($row) {
        var price = parseFloat($row.find('.product-price').val()) || 0;
        var qty = parseFloat($row.find('.product-qty').val()) || 0;
        var total = Math.round(price * qty);
        $row.find('.product-total').val(total);
    }

    function recalcGrandTotal() {
        var total = 0;
        getOrderRows().each(function () {
            total += parseFloat($(this).find('.product-total').val()) || 0;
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
            var qty = parseFloat($row.find('.product-qty').val()) || 0;
            var basePrice = parseFloat($row.attr('data-base-price'));
            var unitPrice = isFinite(basePrice) && basePrice > 0
                ? basePrice
                : (parseFloat($select.find('option:selected').data('price')) || parseFloat($row.find('.product-price').val()) || 0);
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

        $.post(orderSaveApiUrl, { data: JSON.stringify(payload) }, function (resp) {
            if (resp && resp.error) {
                alert('Failed to save order: ' + resp.error);
                isSubmittingOrder = false;
                $('#saveOrder').prop('disabled', false).text('Save');
                return;
            }
            window.location.href = 'index.html';
        }).fail(function () {
            alert('Failed to save order.');
            isSubmittingOrder = false;
            $('#saveOrder').prop('disabled', false).text('Save');
        });
    });
});