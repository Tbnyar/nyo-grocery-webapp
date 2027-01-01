$(function () {
    var API_BASE = (typeof apiBaseUrl !== 'undefined' && apiBaseUrl)
        ? apiBaseUrl.replace(/\/+$/, '')
        : 'http://127.0.0.1:5050';

    var PRODUCTS = [];
    var TOOLS = [];
    var UOMS = [];

    var PRODUCT_IMAGE_MAP = [
        { keys: ['milk'], file: 'milk.jpg' },
        { keys: ['egg'], file: 'eggs.jpg' },
        { keys: ['banana'], file: 'banana.jpg' },
        { keys: ['onion'], file: 'onions.jpg' },
        { keys: ['cabbage', 'lettuce'], file: 'Lettuce-Iceberg.jpg' },
        { keys: ['rice'], file: 'Basmati-Rice.jpg' },
        { keys: ['bread'], file: 'wholemeal-bread.jpg' },
        { keys: ['apple'], file: 'apples.jpg' },
        { keys: ['beef'], file: 'Beef.jpg' },
        { keys: ['pork', 'sausage'], file: 'Pork-Sausages.jpg' },
        { keys: ['coffee'], file: 'Coffee.jpg' },
        { keys: ['tea'], file: 'Tea-Bags.jpg' },
        { keys: ['oil'], file: 'oil.jpg' },
        { keys: ['olive'], file: 'Olive-Oil.jpg' },
        { keys: ['tomato'], file: 'Tomatoes.jpg' },
        { keys: ['potato'], file: 'potatos.jpg' },
        { keys: ['cucumber'], file: 'Cucumber.jpg' },
        { keys: ['pea'], file: 'peas.jpg' },
        { keys: ['pasta'], file: 'Pasta-Penne.jpg' },
        { keys: ['ketchup'], file: 'Ketchup.jpg' },
        { keys: ['chocolate'], file: 'Chocolate.jpg' },
        { keys: ['yogurt'], file: 'yogurt.jpg' },
        { keys: ['butter'], file: 'Salted-Butter.jpg' },
        { keys: ['orange'], file: 'orangejuice.jpg' },
        { keys: ['water'], file: 'water.jpg' }
    ];

    var TOOL_IMAGE_MAP = [
        { keys: ['hammer'], file: 'Claw-Hammer.jpg' },
        { keys: ['screwdriver'], file: 'Screwdriver-Set.jpg' },
        { keys: ['wrench'], file: 'Adjustable-Wrench.jpg' },
        { keys: ['tape'], file: 'Measuring-Tape.jpg' },
        { keys: ['drill'], file: 'Cordless-Drill.jpg' },
        { keys: ['glue'], file: 'Electric-Glue-Gun.jpg' },
        { keys: ['mop'], file: 'mop.jpg' },
        { keys: ['microfiber', 'cloth'], file: 'Microfiber-Cloth-Pack.jpg' },
        { keys: ['broom', 'dustpan'], file: 'dustpan.jpg' },
        { keys: ['pan'], file: 'pan.jpg' },
        { keys: ['knife'], file: 'Stainless-Knife-Set.jpg' },
        { keys: ['extension', 'cord', 'socket'], file: 'Extension.jpg' },
        { keys: ['flashlight', 'torch'], file: 'LED-Flashlight.jpg' },
        { keys: ['bulb'], file: 'LED-Bulb-Pack.jpg' },
        { keys: ['tool box', 'toolbox'], file: 'Plastic-Tool-Box.jpg' },
        { keys: ['storage', 'bin'], file: 'Stackable-Storage-Bin.jpg' }
    ];

    function escapeHtml(v) {
        return $('<div>').text(v == null ? '' : String(v)).html();
    }

    function money(v) {
        if (typeof formatKs === 'function') return formatKs(v);
        return Math.round(parseFloat(v) || 0).toLocaleString('en-US') + ' Ks';
    }

    function resolveProductImage(product) {
        var raw = (product.image_url || product.image_path || product.image || '').trim();
        if (raw) {
            if (/^(data:|https?:\/\/)/i.test(raw)) return raw;
            var clean = raw.replace(/^\/+/, '');
            return clean.indexOf('images/') === 0 ? clean : 'images/' + clean;
        }
        var name = (product.name || '').toLowerCase();
        for (var i = 0; i < PRODUCT_IMAGE_MAP.length; i++) {
            var entry = PRODUCT_IMAGE_MAP[i];
            if (entry.keys.some(function (k) { return name.indexOf(k) !== -1; })) {
                return 'images/' + entry.file;
            }
        }
        return 'images/bg.jpg';
    }

    function resolveToolImage(tool) {
        var raw = (tool.image_path || tool.image || '').trim();
        if (raw) {
            if (/^(data:|https?:\/\/)/i.test(raw)) return raw;
            var clean = raw.replace(/^\/+/, '');
            return clean.indexOf('images/') === 0 ? clean : 'images/tool/' + clean;
        }
        var name = (tool.name || '').toLowerCase();
        for (var i = 0; i < TOOL_IMAGE_MAP.length; i++) {
            var entry = TOOL_IMAGE_MAP[i];
            if (entry.keys.some(function (k) { return name.indexOf(k) !== -1; })) {
                return 'images/tool/' + entry.file;
            }
        }
        return 'images/bg.jpg';
    }

    function renderProductsTable() {
        var $tbody = $('#productsManageTable tbody');
        if (!$tbody.length) return;
        if (!PRODUCTS.length) {
            $tbody.html('<tr><td colspan="5" class="text-center text-muted">No products found.</td></tr>');
            return;
        }

        var html = PRODUCTS.map(function (p) {
            var id = p.product_id || p.id;
            var imgSrc = resolveProductImage(p);
            return '<tr>' +
                '<td><img class="prod-thumb-img" src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(p.name) + '" onerror="this.onerror=null;this.src=\'images/bg.jpg\';"></td>' +
                '<td>' + escapeHtml(p.name) + '</td>' +
                '<td>' + escapeHtml(p.uom_name || p.uom_text || p.unit || '') + '</td>' +
                '<td>' + money(p.price_per_unit) + '</td>' +
                '<td>' +
                    '<button type="button" class="btn btn-info btn-xs edit-prod-btn" data-id="' + id + '">Edit</button> ' +
                    '<button type="button" class="btn btn-danger btn-xs del-prod-btn" data-id="' + id + '">Delete</button>' +
                '</td>' +
            '</tr>';
        }).join('');
        $tbody.html(html);
    }

    function renderToolsTable() {
        var $tbody = $('#toolsManageTable tbody');
        if (!$tbody.length) return;
        if (!TOOLS.length) {
            $tbody.html('<tr><td colspan="5" class="text-center text-muted">No tools found.</td></tr>');
            return;
        }

        var html = TOOLS.map(function (t) {
            var id = t.tool_id || t.id;
            var imgSrc = resolveToolImage(t);
            return '<tr>' +
                '<td><img class="tool-thumb-img" src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(t.name) + '" onerror="this.onerror=null;this.src=\'images/bg.jpg\';"></td>' +
                '<td>' + escapeHtml(t.name) + '</td>' +
                '<td>' + escapeHtml(t.type || t.tool_type || '') + '</td>' +
                '<td>' + money(t.price) + '</td>' +
                '<td>' +
                    '<button type="button" class="btn btn-info btn-xs edit-tool-btn" data-id="' + id + '">Edit</button> ' +
                    '<button type="button" class="btn btn-danger btn-xs del-tool-btn" data-id="' + id + '">Delete</button>' +
                '</td>' +
            '</tr>';
        }).join('');
        $tbody.html(html);
    }

    function loadUoms() {
        return $.get(API_BASE + '/getUOM').done(function (rows) {
            UOMS = Array.isArray(rows) ? rows : [];
            var opts = UOMS.map(function (u) {
                var uid = u.uom_id || u.id;
                return '<option value="' + uid + '">' + escapeHtml(u.uom_name || u.name) + '</option>';
            }).join('');
            $('#prodUomSelect').html(opts);
        });
    }

    function loadProducts() {
        $.get(API_BASE + '/getProducts')
            .done(function (rows) {
                PRODUCTS = Array.isArray(rows) ? rows : [];
                renderProductsTable();
            })
            .fail(function () {
                $('#productsManageTable tbody').html('<tr><td colspan="5" class="text-center text-danger">Failed to load products.</td></tr>');
            });
    }

    function loadTools() {
        $.get(API_BASE + '/getTools')
            .done(function (rows) {
                TOOLS = Array.isArray(rows) ? rows : [];
                renderToolsTable();
            })
            .fail(function () {
                $('#toolsManageTable tbody').html('<tr><td colspan="5" class="text-center text-danger">Failed to load tools from /getTools.</td></tr>');
            });
    }

    $('#openAddProductBtn').on('click', function () {
        $('#productModalTitle').text('Add New Product');
        $('#prodIdInput').val('');
        $('#prodNameInput').val('');
        $('#prodPriceInput').val('');
        $('#prodImageFile').val('');
        $('#prodImageUrlInput').val('');
        $('#productModal').modal('show');
    });

    $(document).on('click', '.edit-prod-btn', function () {
        var id = Number($(this).data('id'));
        var p = PRODUCTS.find(function (x) { return Number(x.product_id || x.id) === id; });
        if (!p) return;
        $('#productModalTitle').text('Edit Product');
        $('#prodIdInput').val(id);
        $('#prodNameInput').val(p.name || '');
        $('#prodPriceInput').val(p.price_per_unit || 0);
        $('#prodImageFile').val('');
        $('#prodImageUrlInput').val(p.image_url || '');
        loadUoms().always(function () {
            $('#prodUomSelect').val(p.uom_id || '');
            $('#productModal').modal('show');
        });
    });

    $('#saveProductBtn').on('click', function () {
        var id = $('#prodIdInput').val();
        var payload = {
            product_id: id || null,
            name: ($('#prodNameInput').val() || '').trim(),
            uom_id: $('#prodUomSelect').val(),
            price_per_unit: parseFloat($('#prodPriceInput').val()) || 0,
            image_url: $('#prodImageUrlInput').val() || ''
        };
        if (!payload.name) return alert('Product name is required.');

        var endpoint = id ? '/updateProduct' : '/insertProduct';
        var fileInput = $('#prodImageFile')[0];

        function submitProduct() {
            $.post(API_BASE + endpoint, { data: JSON.stringify(payload) })
                .done(function (resp) {
                    if (resp && resp.error) {
                        alert('Failed to save product: ' + resp.error);
                        return;
                    }
                    $('#productModal').modal('hide');
                    loadProducts();
                })
                .fail(function () {
                    alert('Failed to save product.');
                });
        }

        if (fileInput && fileInput.files && fileInput.files[0]) {
            var fd = new FormData();
            fd.append('image', fileInput.files[0]);
            $.ajax({
                url: API_BASE + '/uploadImage',
                type: 'POST',
                data: fd,
                processData: false,
                contentType: false
            }).done(function (res) {
                if (res && res.image_url) payload.image_url = res.image_url;
                submitProduct();
            }).fail(function () {
                if (confirm('Image upload failed. Save product without uploading the new image?')) {
                    submitProduct();
                }
            });
        } else {
            submitProduct();
        }
    });

    $(document).on('click', '.del-prod-btn', function () {
        var id = $(this).data('id');
        if (!confirm('Delete this product?')) return;
        $.post(API_BASE + '/deleteProduct', { product_id: id })
            .done(loadProducts)
            .fail(function () { alert('Failed to delete product.'); });
    });

    $('#openAddToolBtn').on('click', function () {
        $('#toolModalTitle').text('Add New Tool');
        $('#toolIdInput').val('');
        $('#toolNameInput').val('');
        $('#toolTypeInput').val('hand-tools');
        $('#toolPriceInput').val('');
        $('#toolImagePathInput').val('images/tool/');
        $('#toolModal').modal('show');
    });

    $(document).on('click', '.edit-tool-btn', function () {
        var id = Number($(this).data('id'));
        var t = TOOLS.find(function (x) { return Number(x.tool_id || x.id) === id; });
        if (!t) return;
        $('#toolModalTitle').text('Edit Tool');
        $('#toolIdInput').val(id);
        $('#toolNameInput').val(t.name || '');
        $('#toolTypeInput').val(t.type || t.tool_type || 'hand-tools');
        $('#toolPriceInput').val(t.price || 0);
        $('#toolImagePathInput').val(t.image_path || '');
        $('#toolModal').modal('show');
    });

    $('#saveToolBtn').on('click', function () {
        var id = $('#toolIdInput').val();
        var payload = {
            tool_id: id || null,
            name: ($('#toolNameInput').val() || '').trim(),
            type: $('#toolTypeInput').val(),
            price: parseFloat($('#toolPriceInput').val()) || 0,
            image_path: ($('#toolImagePathInput').val() || '').trim()
        };
        if (!payload.name) return alert('Tool name is required.');

        var endpoint = id ? '/updateTool' : '/insertTool';
        $.post(API_BASE + endpoint, { data: JSON.stringify(payload) })
            .done(function (resp) {
                if (resp && resp.error) {
                    alert('Failed to save tool: ' + resp.error);
                    return;
                }
                $('#toolModal').modal('hide');
                loadTools();
            })
            .fail(function () { alert('Failed to save tool.'); });
    });

    $(document).on('click', '.del-tool-btn', function () {
        var id = $(this).data('id');
        if (!confirm('Delete this tool?')) return;
        $.post(API_BASE + '/deleteTool', { tool_id: id })
            .done(loadTools)
            .fail(function () { alert('Failed to delete tool.'); });
    });

    loadUoms();
    loadProducts();
    loadTools();
});