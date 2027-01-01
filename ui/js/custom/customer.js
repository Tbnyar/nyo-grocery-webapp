$(function () {
    var NEW_YEAR_DISCOUNT = 0.40;

    var categoryRules = [
        { cat: "fruits",     keys: ["banana", "apple", "orange", "mango", "pear", "grapes", "strawberry"] },
        { cat: "vegetables", keys: ["onion", "cabbage", "carrot", "potato", "tomato", "cucumber", "lettuce", "peas", "garlic", "brocoli", "broccoli"] },
        { cat: "dairy",      keys: ["milk", "egg", "yogurt", "cheese", "butter", "cream"] },
        { cat: "meat",       keys: ["beef", "chicken", "pork", "sausage", "fish", "mutton"] },
        { cat: "bakery",     keys: ["bread", "rice", "pasta", "biscuit", "cake", "flour", "noodle"] },
        { cat: "pantry",     keys: ["ketchup", "beans", "oil", "coffee", "tea", "chocolate", "salt", "sugar", "honey"] },
        { cat: "drinks",     keys: ["water", "juice", "soda", "cola"] },
        { cat: "household",  keys: ["eraser", "soap", "cleaner", "paper", "tissue"] }
    ];

    var imageMap = [
        { keys: ["greek yogurt", "yogurt"],           file: "yogurt.jpg" },
        { keys: ["whole milk"],                     file: "milk.jpg" },
        { keys: ["milk"],                           file: "milk.jpg" },
        { keys: ["banana"],                         file: "banana.jpg" },
        { keys: ["red apples", "apples"],           file: "apples.jpg" },
        { keys: ["onions"],                         file: "onions.jpg" },
        { keys: ["cabbage"],                        file: "cabbage.jpg" },
        { keys: ["carrots"],                        file: "carrots.jpg" },
        { keys: ["potatoes", "potato"],             file: "potatos.jpg" },
        { keys: ["tomatoes", "tomato"],             file: "Tomatoes.jpg" },
        { keys: ["cucumber"],                       file: "Cucumber.jpg" },
        { keys: ["lettuce"],                        file: "Lettuce-Iceberg.jpg" },
        { keys: ["wholemeal bread", "bread"],       file: "wholemeal-bread.jpg" },
        { keys: ["orange juice", "orangejuice"],    file: "orangejuice.jpg" },
        { keys: ["pasta"],                          file: "Pasta-Penne.jpg" },
        { keys: ["baked beans", "beans"],           file: "Baked-Beans.jpg" },
        { keys: ["tea bags", "tea"],                file: "Tea-Bags.jpg" },
        { keys: ["mineral water", "water"],         file: "water.jpg" },
        { keys: ["cheddar biscuits", "biscuits"],   file: "Cheddar-Biscuits.jpg" },
        { keys: ["beef"],                           file: "Beef.jpg" },
        { keys: ["cheddar cheese", "cheese"],       file: "Cheese.jpg" },
        { keys: ["salted butter", "butter"],        file: "Salted-Butter.jpg" },
        { keys: ["instant coffee", "coffee"],       file: "Coffee.jpg" },
        { keys: ["dark chocolate", "chocolate"],    file: "Chocolate.jpg" },
        { keys: ["ketchup"],                        file: "Ketchup.jpg" },
        { keys: ["olive oil"],                      file: "Olive-Oil.jpg" },
        { keys: ["sunflower oil", "oil"],           file: "oil.jpg" },
        { keys: ["pork sausages", "sausage"],       file: "Pork-Sausages.jpg" },
        { keys: ["frozen peas", "peas"],            file: "peas.jpg" },
        { keys: ["basmati rice", "rice"],           file: "Basmati-Rice.jpg" },
        { keys: ["chicken breast", "chicken"],      file: "chickenbreast.jpg" },
        { keys: ["eggs", "egg"],                    file: "eggs.jpg" },
        { keys: ["eraser"],                         file: "eraser.jpg" },
        { keys: ["brocoli", "broccoli"],            file: "broccoli.jpg" }
    ];

    var CART_STORAGE_KEY = 'gsms_customer_cart_v1';
    var allProducts = [];
    var activeDailyTab = "featured";

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function toKsLabel(amount) {
        if (typeof formatKs === "function") return formatKs(amount);
        var num = parseFloat(amount);
        return (isNaN(num) ? 0 : Math.round(num)).toLocaleString("en-US") + " Ks";
    }

    function getDiscountedPrice(amount) {
        var num = parseFloat(amount);
        if (isNaN(num)) return 0;
        return Math.round(num * (1 - NEW_YEAR_DISCOUNT));
    }

    function priceHtml(amount, suffix) {
        var orig = parseFloat(amount) || 0;
        var sale = getDiscountedPrice(orig);
        var tail = suffix ? ' ' + escapeHtml(suffix) : '';
        return '<span class="ny-old ny-strike">' + escapeHtml(toKsLabel(orig)) + '</span>' +
               '<span class="ny-new ny-now">' + escapeHtml(toKsLabel(sale)) + '</span>' + tail;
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
        return "household";
    }

    function findLocalImage(name) {
        var lower = (name || '').toLowerCase();
        for (var i = 0; i < imageMap.length; i++) {
            for (var j = 0; j < imageMap[i].keys.length; j++) {
                if (lower.indexOf(imageMap[i].keys[j]) !== -1) {
                    return imageMap[i].file;
                }
            }
        }
        return null;
    }

    function getImageSrc(product) {
        if (product.image_url && product.image_url.length > 0) {
            return product.image_url;
        }
        var localFile = findLocalImage(product.name);
        if (localFile) {
            return 'images/' + localFile;
        }
        return 'images/nyo-favicon.svg';
    }

    function buildImgTag(product, className) {
        var imgSrc = getImageSrc(product);
        var clsAttr = className ? ' class="' + escapeHtml(className) + '"' : '';
        return '<img' + clsAttr + ' src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(product.name) + '" onerror="this.onerror=null;this.src=\'images/nyo-favicon.svg\';">';
    }

    function categoryIconSvg(cat) {
        var attrs = 'width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#f8fafc" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
        var icons = {
            fruits: '<svg ' + attrs + '><path d="M12 7.5c-3.2 0-5.5 2.2-5.5 5.4 0 3.7 2.5 6.1 5.5 6.1s5.5-2.4 5.5-6.1c0-3.2-2.3-5.4-5.5-5.4z"/><path d="M12 7.5c0-2.4 1.6-4 3.8-4.2"/></svg>',
            vegetables: '<svg ' + attrs + '><path d="M12 20V9"/><path d="M12 11c-2.8 0-5.5-1.8-6.8-4.2 2.8-.4 5.3.9 6.8 4.2z"/><path d="M12 11c2.8 0 5.5-1.8 6.8-4.2-2.8-.4-5.3.9-6.8 4.2z"/></svg>',
            dairy: '<svg ' + attrs + '><path d="M8.5 3.5h7l1.8 3.6V20a1 1 0 0 1-1 1h-8.6a1 1 0 0 1-1-1V7.1L8.5 3.5z"/><path d="M6.7 11.5h10.6"/></svg>',
            meat: '<svg ' + attrs + '><path d="M14.8 5.2a4.3 4.3 0 0 1 4 7.1l-6.1 6.1a4.3 4.3 0 0 1-7-4l6.1-6.1a4.3 4.3 0 0 1 3-3.1z"/><circle cx="15.8" cy="8.2" r="1.2" fill="#f8fafc" stroke="none"/></svg>',
            bakery: '<svg ' + attrs + '><path d="M4.5 11.5a4 4 0 0 1 4-4h7a4 4 0 0 1 4 4v6.5a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-6.5z"/><path d="M9.5 12v5M14.5 12v5"/></svg>',
            pantry: '<svg ' + attrs + '><rect x="6.5" y="6.5" width="11" height="13.5" rx="1.8"/><path d="M9 6.5V4h6v2.5"/><path d="M6.5 11.5h11"/></svg>',
            drinks: '<svg ' + attrs + '><path d="M6.5 4h11l-1.3 15.5a1.8 1.8 0 0 1-1.8 1.5H9.6a1.8 1.8 0 0 1-1.8-1.5L6.5 4z"/><path d="M7.2 9.5h9.6"/></svg>',
            household: '<svg ' + attrs + '><path d="M6 3h12l-1.2 17.5a1.8 1.8 0 0 1-1.8 1.5H9a1.8 1.8 0 0 1-1.8-1.5L6 3z"/><path d="M6.4 8.5h11.2"/><path d="M12 3v5.5"/></svg>'
        };
        return icons[cat] || '<img src="images/nyo-favicon.svg" alt="NYO" width="32" height="32" style="display:block;margin:auto;">';
    }

    function categoryLabel(cat) {
        var map = {
            fruits: "Fruits",
            vegetables: "Vegetables",
            dairy: "Dairy & Eggs",
            meat: "Meat & Fish",
            bakery: "Bakery & Grains",
            pantry: "Pantry & Canned",
            drinks: "Drinks",
            household: "Household"
        };
        return map[cat] || cat;
    }

    function loadCart() {
        try {
            var raw = localStorage.getItem(CART_STORAGE_KEY);
            var parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function saveCart(cart) {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
        updateCartBadge(cart);
    }

    function updateCartBadge(cart) {
        var list = cart || loadCart();
        var totalQty = list.reduce(function (sum, item) {
            return sum + (parseInt(item.quantity, 10) || 0);
        }, 0);
        $('#cartCount').text(totalQty);
        $('#nyFeaturedCartCount').text(totalQty);
    }

    function addToCart(name) {
        var prod = allProducts.find(function (p) {
            return String(p.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase();
        });
        var cart = loadCart();
        var prodId = prod ? prod.product_id : name;
        var origPrice = prod ? (parseFloat(prod.price_per_unit) || 0) : 0;
        var salePrice = getDiscountedPrice(origPrice);

        var existing = cart.find(function (item) {
            return String(item.product_id) === String(prodId);
        });

        if (existing) {
            existing.quantity += 1;
            existing.price_per_unit = salePrice;
            existing.original_price = origPrice;
            existing.discount_percent = 40;
        } else {
            cart.push({
                product_id: prodId,
                name: prod ? prod.name : name,
                price_per_unit: salePrice,
                original_price: origPrice,
                discount_percent: 40,
                uom_name: prod ? (prod.uom_name || '') : '',
                quantity: 1
            });
        }

        saveCart(cart);

        $('<div class="cart-toast"></div>')
            .text('Added ' + name + ' (40% NY Off) to cart')
            .css({
                position: 'fixed', bottom: '24px', right: '24px',
                background: '#0b7d4e', color: '#fff', padding: '10px 16px',
                borderRadius: '8px', fontSize: '13px', zIndex: 9999
            })
            .appendTo('body')
            .fadeIn(200)
            .delay(1200)
            .fadeOut(400, function () { $(this).remove(); });
    }

    function renderCategoryTiles(filterCat) {
        var counts = {};
        $.each(allProducts, function (i, p) {
            var c = getCategory(p.name);
            counts[c] = (counts[c] || 0) + 1;
        });

        var cats = Object.keys(counts);
        if (filterCat && filterCat !== "all") {
            cats = cats.filter(function (c) { return c === filterCat; });
        }

        var html = '';
        $.each(cats, function (i, c) {
            html += '<div class="cat-tile" data-cat="' + escapeHtml(c) + '">' +
                '<div class="cat-tile-emoji" style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;">' + categoryIconSvg(c) + '</div>' +
                '<div class="cat-tile-name">' + escapeHtml(categoryLabel(c)) + '</div>' +
                '<div class="cat-tile-count">' + counts[c] + ' items</div>' +
            '</div>';
        });
        $('#categoryTiles').html(html);
    }

    function renderFeatured(filterCat, searchTerm) {
        var html = '';
        $.each(allProducts, function (i, p) {
            var c = getCategory(p.name);
            if (filterCat && filterCat !== "all" && c !== filterCat) return;
            if (searchTerm && String(p.name || '').toLowerCase().indexOf(searchTerm) === -1) return;

            var unitSuffix = p.uom_name ? '/ ' + p.uom_name : '';
            html += '<div class="prod-card ny-card-ready">' +
                '<span class="ny-badge-40">-40% NY</span>' +
                buildImgTag(p, '') +
                '<div class="prod-cat">' + escapeHtml(categoryLabel(c)) + '</div>' +
                '<div class="prod-name">' + escapeHtml(p.name) + '</div>' +
                '<div class="prod-price">' + priceHtml(p.price_per_unit, unitSuffix) + '</div>' +
                '<button class="btn-add-cart" data-name="' + escapeHtml(p.name) + '">+ Add</button>' +
            '</div>';
        });
        if (!html) {
            html = '<div style="grid-column:1/-1;text-align:center;color:#777;padding:30px 0;">No products found.</div>';
        }
        $('#featuredGrid').html(html);
    }

    function pickProductsByName(names) {
        var result = [];
        $.each(names, function (i, target) {
            var lowerTarget = String(target).toLowerCase();
            var match = allProducts.find(function (p) {
                return String(p.name || '').trim().toLowerCase() === lowerTarget;
            });
            if (!match) {
                match = allProducts.find(function (p) {
                    return String(p.name || '').trim().toLowerCase().indexOf(lowerTarget) !== -1;
                });
            }
            if (match && result.indexOf(match) === -1) {
                result.push(match);
            }
        });
        return result;
    }

    function getDailyList(tab) {
        if (tab === "popular") {
            return pickProductsByName(["banana", "cabbage"]);
        }
        if (tab === "new") {
            return pickProductsByName(["broccoli", "yogurt"]);
        }
        return allProducts.slice(0, 4);
    }

    function renderDaily(tab) {
        activeDailyTab = tab || activeDailyTab || "featured";
        var html = '';
        var list = getDailyList(activeDailyTab);
        $.each(list, function (i, p) {
            html += '<div class="daily-card ny-card-ready">' +
                '<span class="ny-badge-40">-40% NY</span>' +
                buildImgTag(p, '') +
                '<div class="daily-name">' + escapeHtml(p.name) + '</div>' +
                '<div class="daily-price">' + priceHtml(p.price_per_unit, '') + '</div>' +
                '<button class="btn-add-cart" data-name="' + escapeHtml(p.name) + '" style="width:100%">+ Add</button>' +
            '</div>';
        });
        $('#dailyGrid').html(html);
    }

    function renderMiniRow(selector, list) {
        var html = '';
        $.each(list, function (i, p) {
            html += '<div class="mini-card ny-card-ready" data-name="' + escapeHtml(p.name) + '">' +
                '<span class="ny-badge-40">-40%</span>' +
                buildImgTag(p, '') +
                '<div>' +
                    '<div class="mini-name">' + escapeHtml(p.name) + '</div>' +
                    '<div class="mini-price">' + priceHtml(p.price_per_unit, '') + '</div>' +
                '</div>' +
            '</div>';
        });
        $(selector).html(html);
    }

    function renderMiniRows() {
        var sorted = allProducts.slice().sort(function (a, b) {
            return parseFloat(b.price_per_unit) - parseFloat(a.price_per_unit);
        });
        renderMiniRow('#miniTopSells', allProducts.slice(0, 3));
        renderMiniRow('#miniTopRated', sorted.slice(0, 3));
        renderMiniRow('#miniTrending', allProducts.slice(3, 6));
        renderMiniRow('#miniRecent', allProducts.slice(-3));
    }

    updateCartBadge();

    var apiUrl = (typeof productListApiUrl !== 'undefined' && productListApiUrl)
        ? productListApiUrl
        : '/getProducts';

    $.get(apiUrl)
        .done(function (response) {
            var list = Array.isArray(response) ? response : ((response && response.products) || []);
            if (!list.length) {
                $('#featuredGrid').html('<div style="grid-column:1/-1;text-align:center;color:#777;padding:30px 0;">No products found.</div>');
                return;
            }
            allProducts = list;

            renderCategoryTiles("all");
            renderFeatured("all", "");
            renderDaily(activeDailyTab);
            renderMiniRows();
            updateCartBadge();
        })
        .fail(function () {
            $('#featuredGrid').html('<div style="grid-column:1/-1;text-align:center;color:#c0392b;padding:30px 0;">Unable to load products from API.</div>');
        });

    $(document).on('click', '#dailyTabs .tab-link', function () {
        $('#dailyTabs .tab-link').removeClass('active');
        $(this).addClass('active');
        var tab = $(this).data('tab') || $(this).text().trim().toLowerCase();
        renderDaily(tab);
    });

    var activeCat = "all";
    var activeSearch = "";

    $(document).on('click', '.section-filter .filter-link', function () {
        $(this).closest('.section-filter').find('.filter-link').removeClass('active');
        $(this).addClass('active');
        activeCat = $(this).data('cat');
        renderFeatured(activeCat, activeSearch);
    });

    $('#headerSearchBtn').on('click', function () {
        activeSearch = $('#headerSearch').val().trim().toLowerCase();
        activeCat = $('#headerCategory').val();
        renderFeatured(activeCat, activeSearch);
        var target = $('#featured');
        if (target.length) {
            $('html,body').animate({ scrollTop: target.offset().top - 60 }, 400);
        }
    });

    $('#headerSearch').on('keypress', function (e) {
        if (e.which === 13) $('#headerSearchBtn').click();
    });

    $(document).on('click', '.cat-tile', function () {
        var c = $(this).data('cat');
        activeCat = c;
        $('.section-filter .filter-link').removeClass('active');
        $('.section-filter .filter-link[data-cat="' + c + '"]').addClass('active');
        renderFeatured(c, activeSearch);
        var target = $('#featured');
        if (target.length) {
            $('html,body').animate({ scrollTop: target.offset().top - 60 }, 400);
        }
    });

    $(document).on('click', '.btn-add-cart', function () {
        var name = $(this).data('name');
        addToCart(name);
    });
});